import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Painting, readPainting } from "../src/paint.ts";
import {
  StudioClient,
  outputLength,
  writeZcm1,
} from "../../../sdk/typescript/index.ts";

test("an offline client rejects commands and no WebHID device is opened", async () => {
  const s = new StudioClient();
  await assert.rejects(s.command(0, "pulse"), /offline/);
  s.close();
  const disabled = { opened: false };
  assert.equal(outputLength(disabled), 0);
  await assert.rejects(writeZcm1(disabled, [0, 0, 0]), /unavailable/);
});
test("invalid JSON cannot replace a drawing", () => {
  const drawing = new Painting();
  const saved = drawing.serialize();
  assert.throws(() => drawing.load("{}"));
  assert.throws(() => readPainting('{"units":"metres","hands":[]}'));
  assert.equal(drawing.serialize(), saved);
});
test(
  "load the selected real two-hand project and retain every point after suspension",
  { skip: !process.env.MOVE_PAINT_FILE },
  async () => {
    const source = await readFile(process.env.MOVE_PAINT_FILE, "utf8");
    const drawing = new Painting();
    drawing.load(source);
    assert.ok(drawing.hands.every((h) => h.strokes.length));
    drawing.pause();
    assert.deepEqual(
      JSON.parse(drawing.serialize()).hands,
      JSON.parse(source).hands,
    );
  },
);

test("subscribe once, match command IDs, reconnect and stop cleanly without devices", async (t) => {
  const opened = [];
  const actual = globalThis.WebSocket;
  // Transport-only test. Never opens a socket or supplies a sensor sample.
  class Socket {
    readyState = 1;
    requests = [];
    constructor() {
      opened.push(this);
    }
    send(message) {
      this.requests.push(JSON.parse(message));
    }
    close() {
      this.readyState = 3;
      this.onclose?.();
    }
    respond(payload) {
      this.onmessage({ data: JSON.stringify(payload) });
    }
  }
  globalThis.WebSocket = Socket;
  t.after(() => {
    globalThis.WebSocket = actual;
  });
  const client = new StudioClient();
  t.after(() => client.close());
  const stops = [];
  const off = client.subscribe((s) => stops.push(s.ready));
  const second = client.subscribe(() => {});
  assert.equal(opened.length, 1);
  const socket = opened[0];
  socket.respond({ ready: true, devices: [] });
  const a = client.command(0, "idleDelay", 60),
    b = client.command(0, "oscPort", 9001);
  socket.respond({
    type: "ack",
    request: socket.requests[1].request,
    ok: true,
  });
  await b;
  socket.respond({
    type: "ack",
    request: socket.requests[0].request,
    ok: false,
    error: "Rejected",
  });
  await assert.rejects(a, /Rejected/);
  const pending = client.command(0, "idleDelay", 60);
  socket.close();
  await assert.rejects(pending, /Disconnected/);
  assert.deepEqual(stops, [true, false]);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal(opened.length, 2);
  socket.respond({ ready: true, devices: [] });
  assert.deepEqual(stops, [true, false]);
  off();
  second();
  assert.equal(opened[1].readyState, 3);
});
