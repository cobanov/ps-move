// Development-only WASI replay of recorded, calibrated two-half samples.
// No HID packets are created. This compares filters independently of USB calibration.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { WASI } from "node:wasi";
import { createBrowserTracker } from "../../games/neon-hat/wasm-motion.js";
import published from "../../website/public/play/motion-v1.js";
import { MoveInput, radians } from "../../games/neon-hat/move-input.js";
const moduleBytes = readFileSync(
  new URL(
    "../../desktop/target/wasm32-wasip1/release/examples/wasm_tracker.wasm",
    import.meta.url,
  ),
);
const compiled = new WebAssembly.Module(moduleBytes);
const browserModule = new WebAssembly.Module(published);
function createTracker() {
  const wasi = new WASI({
    version: "preview1",
    args: [],
    env: {},
    preopens: {},
  });
  const mod = new WebAssembly.Instance(compiled, wasi.getImportObject());
  wasi.initialize(mod);
  return mod.exports;
}
function rows(path, len) {
  return readFileSync(path, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const values = line.split(",").map(Number);
      assert.equal(values.length, len);
      assert.ok(values.every(Number.isFinite));
      return values;
    });
}
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
function distance(q, r) {
  const cos = Math.abs(dot(q, r)) / Math.sqrt(dot(q, q) * dot(r, r));
  assert.ok(Number.isFinite(cos));
  return (2 * Math.acos(Math.min(1, cos)) * 180) / Math.PI;
}
function relative([w, x, y, z], [a, b, c, d]) {
  // inverse(first) * current. Game controls measure changes from a neutral pose.
  return [
    w * a + x * b + y * c + z * d,
    w * b - x * a - y * d + z * c,
    w * c + x * d - y * a - z * b,
    w * d - x * c + y * b - z * a,
  ];
}
const args = process.argv.slice(2);
if (args.length !== 2)
  throw Error("Provide capture.imu.csv and python-reference.csv");
const capture = rows(args[0], 17),
  ref = rows(args[1], 7);
assert.ok(capture.length && capture.length === ref.length);
const runs = new Map();
for (const [i, row] of capture.entries()) {
  assert.deepEqual(row.slice(0, 3), ref[i].slice(0, 3));
  const [slot, ns, sequence, buttons, , ...imu] = row,
    t = ns / 1e9;
  if (!runs.has(slot))
    runs.set(slot, {
      wasm: createTracker(),
      browser: createBrowserTracker(browserModule),
      js: new MoveInput(0),
      begin: t,
      jsError: [],
      relativeError: [],
      travel: [],
      wasmError: [],
      msJS: 0,
      msWasm: 0,
      missing: 0,
    });
  const run = runs.get(slot),
    { wasm, js } = run;
  const start = performance.now();
  wasm.update_report(t, sequence, buttons, ...imu);
  const q = [0, 1, 2, 3].map((i) => wasm.component(i));
  run.msWasm += performance.now() - start;
  // Convert g and rad/s into the units expected by the JS filter without quantizing.
  const sample = {
    sequence,
    accel: [0, 6].map((i) => imu.slice(i, i + 3).map((v) => v * 4096)),
    gyro: [3, 9].map((i) => imu.slice(i, i + 3).map((v, k) => v / radians[k])),
  };
  // Pass only recorded samples through the shipped adapter, with factory
  // calibration already applied. This does not verify raw WebHID calibration.
  const delivered = run.browser({...sample, mask: buttons}, ns / 1e6, [0,0,0], radians);
  assert.ok(distance(delivered, q) < 0.0001, "Browser adapter mismatch at " + i);
  const beginJS = performance.now();
  const accepted = js.track(sample, ns / 1e6);
  run.msJS += performance.now() - beginJS;
  if (t - run.begin < 2) continue;
  const reference = ref[i].slice(3);
  run.wasmError.push(distance(q, reference));
  if (accepted && js.q) {
    run.home ??= [js.q, reference];
    run.jsError.push(distance(js.q, reference));
    run.relativeError.push(
      distance(relative(run.home[0], js.q), relative(run.home[1], reference)),
    );
    run.travel.push(distance(run.home[1], reference));
  } else run.missing++;
}
const report = (a) => {
  if (!a.length) return null;
  a.sort((a, b) => a - b);
  return { n: a.length, p95: a[Math.ceil(0.95 * a.length) - 1], max: a.at(-1) };
};
console.log("WASI module bytes", moduleBytes.length);
for (const [slot, run] of runs) {
  const result = {
    slot,
    wasm: report(run.wasmError),
    js: report(run.jsError),
    centeredJS: report(run.relativeError),
    referenceTravel: report(run.travel),
    missing: run.missing,
    js_ms: run.msJS,
    wasm_ms: run.msWasm,
  };
  console.log(JSON.stringify(result));
  assert.ok(result.wasm?.p95 <= 1);
}
