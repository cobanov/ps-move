import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createReactor} from '../games/neon-hat/wasm-motion.js';
import bytes from '../website/public/play/motion-v1.js';

test('the public WASI adapter starts without any device or sample', async () => {
  const module = await WebAssembly.compile(bytes);
  const left = createReactor(module);
  const right = createReactor(module);
  assert.notEqual(left.memory.buffer, right.memory.buffer);
  for (const hand of [left, right]) {
    for (let i=0; i<4; i++) assert.ok(Number.isNaN(hand.component(i)));
  }
});

test('the game allows WASM without enabling JS eval or network connections', async () => {
  const policy = await readFile(new URL('../website/public/_headers', import.meta.url),'utf8');
  assert.match(policy,/script-src 'self' 'wasm-unsafe-eval';/);
  assert.match(policy,/connect-src 'none';/);
  assert.ok(!policy.includes("'unsafe-eval'"));
});
