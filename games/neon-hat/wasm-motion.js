// One WASI reactor per hand. The module receives only the two IMU samples, time,
// report number and buttons. It has no access to files, the network or HID.
export function createReactor(module) {
  let api;
  const wasi = {
    environ_sizes_get(count, size) {
      const memory = new DataView(api.memory.buffer);
      memory.setUint32(count, 0, true);
      memory.setUint32(size, 0, true);
      return 0;
    },
    environ_get: () => 0,
    clock_time_get: () => 52, // WASI ENOSYS. Tracking uses the report timestamp.
    fd_write: () => 8, // WASI EBADF. No standard streams.
    proc_exit(code) { throw new Error('Motion reactor exited (' + code + ')'); },
  };
  api = new WebAssembly.Instance(module, {wasi_snapshot_preview1:wasi}).exports;
  api._initialize();
  if (typeof api.update_report !== 'function' || typeof api.component !== 'function')
    throw new Error('Incompatible motion module');
  return api;
}

export function createBrowserTracker(module) {
  const api = createReactor(module);
  const samples = new Float64Array(12);
  return (report, ms, bias, scale) => {
    for (let half = 0; half < 2; half++) {
      for (let i = 0; i < 3; i++) {
        samples[half*6+i] = report.accel[half][i] / 4096;
        samples[half*6+3+i] = (report.gyro[half][i] - bias[i]) * scale[i];
      }
    }
    api.update_report(ms/1000, report.sequence, report.mask, ...samples);
    const q = [api.component(0), api.component(1), api.component(2), api.component(3)];
    if (Math.abs(Math.hypot(...q)-1) < 0.001) return q;
    throw new Error('Motion filter lost orientation');
  };
}

export async function loadBrowserTracker() {
  // A same-origin ES module keeps the game's connect-src 'none' policy intact.
  const url = new URL('motion-v1.js', import.meta.url);
  const {default: bytes} = await import(url.href);
  const module = await WebAssembly.compile(bytes);
  return () => createBrowserTracker(module);
}
