import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK, quant8, dequant8, bytes8, rawBytes, pack8, unpack8, squeezeState, restoreState, stateBytes, squeezeParams, restoreParams, paramBytes } from '../src/squeeze.mjs';

test('quant8: blocks of 64, one scale each, the largest value of a block maps to 127', () => {
  const a = Float32Array.from({ length: 130 }, (_, i) => Math.sin(i) * (i < 64 ? 1 : i < 128 ? 10 : 0.5));
  const p = quant8(a);
  assert.equal(BLOCK, 64);
  assert.equal(p.n, 130); assert.equal(p.block, 64); assert.equal(p.scales.length, 3); assert.equal(p.q.length, 130);
  for (let b = 0; b < 3; b++) {
    const seg = a.subarray(b * 64, Math.min(130, b * 64 + 64)), m = Math.max(...seg.map(Math.abs));
    assert.equal(p.scales[b], Math.fround(m / 127));
    assert.equal(Math.max(...p.q.subarray(b * 64, b * 64 + seg.length).map(Math.abs)), 127);
  }
  const d = dequant8(p);
  assert.ok(d instanceof Float32Array);
  for (let i = 0; i < 130; i++) assert.ok(Math.abs(d[i] - a[i]) <= p.scales[Math.floor(i / 64)] / 2 + 1e-7);
});
test('quant8: a zero block stays zero, a custom block, a negative value, bad input refused', () => {
  const p = quant8(Float32Array.of(0, 0, 0, 0), 2);
  assert.deepEqual(Array.from(p.q), [0, 0, 0, 0]); assert.deepEqual(Array.from(p.scales), [0, 0]);
  assert.deepEqual(Array.from(dequant8(p)), [0, 0, 0, 0]);
  const q = quant8(Float64Array.of(-127, 1, 2, 3), 4);
  assert.deepEqual(Array.from(q.q), [-127, 1, 2, 3]); assert.equal(q.scales[0], 1);
  assert.equal(quant8([1, 2]), null); assert.equal(quant8(Float32Array.of(1, NaN)), null); assert.equal(quant8(Float32Array.of(1, Infinity)), null);
  assert.equal(quant8(Float32Array.of(1), 0), null); assert.equal(quant8(Float32Array.of(1), 1.5), null); assert.equal(quant8(Float32Array.of(1), 65536), null);
  assert.notEqual(quant8(Float32Array.of(1), 65535), null);
  assert.equal(quant8(new DataView(new ArrayBuffer(4))), null); assert.equal(quant8(null), null);
  assert.equal(quant8(new Float32Array(0)).n, 0);
});
test('quant8 on exact values, a block of one, and a run of big integers refused', () => {
  const p = quant8(Float32Array.of(1, -1, 0.5, 0), 4);
  assert.deepEqual(Array.from(p.q), [127, -127, 64, 0]); assert.equal(p.scales[0], Math.fround(1 / 127));
  const one = quant8(Float32Array.of(5, -3), 1);
  assert.deepEqual(Array.from(one.q), [127, -127]); assert.deepEqual(Array.from(one.scales), [Math.fround(5 / 127), Math.fround(3 / 127)]);
  assert.notEqual(dequant8(one), null); assert.notEqual(unpack8(pack8(one)), null);
  assert.equal(quant8(new BigInt64Array(2)), null);
  assert.equal(quant8(Float32Array.of(1, 2, NaN, 4), 2), null); assert.equal(quant8(Float32Array.of(NaN), 1), null);
  assert.equal(quant8(Float32Array.of(1, 2, 3, 4, 5), 2).scales.length, 3);
  assert.deepEqual(Array.from(quant8(Float32Array.of(1, 100), 1).q), [127, 127]);
});
test('dequant8 refuses a pack that does not add up', () => {
  const p = quant8(Float32Array.of(1, 2, 3, 4), 2);
  assert.equal(dequant8(null), null);
  assert.equal(dequant8({ ...p, n: 5 }), null);
  assert.equal(dequant8({ ...p, scales: new Float32Array(3) }), null);
  assert.equal(dequant8({ ...p, block: 0 }), null);
  assert.equal(dequant8({ ...p, q: Int8Array.of(1, 2, 3) }), null);
  assert.equal(dequant8({ ...p, scales: [1, 2] }), null);
  assert.equal(dequant8({ ...p, q: [1, 2, 3, 4] }), null);
  assert.equal(dequant8({ ...p, block: 1.5 }), null);
});
test('bytes8 and rawBytes: what a run costs packed and as it was', () => {
  assert.equal(bytes8(64), 6 + 4 + 64);
  assert.equal(bytes8(65), 6 + 8 + 65);
  assert.equal(bytes8(10, 5), 6 + 8 + 10);
  assert.equal(bytes8(0), 6);
  assert.equal(rawBytes(10), 40); assert.equal(rawBytes(10, 8), 80);
});
test('pack8 and unpack8 round-trip exactly, and refuse bytes that are not a whole pack', () => {
  const a = Float32Array.from({ length: 200 }, (_, i) => Math.cos(i * 0.7) * 3);
  const p = quant8(a), b = pack8(p);
  assert.equal(b.length, bytes8(200));
  const u = unpack8(b);
  assert.equal(u.n, 200); assert.equal(u.block, 64);
  assert.deepEqual(Array.from(u.scales), Array.from(p.scales)); assert.deepEqual(Array.from(u.q), Array.from(p.q));
  assert.deepEqual(Array.from(pack8(u)), Array.from(b));
  assert.equal(unpack8(b.subarray(0, b.length - 1)), null);
  assert.equal(unpack8(new Uint8Array(5)), null);
  assert.equal(unpack8(null), null);
  const z = b.slice(); z[4] = 0; z[5] = 0;
  assert.equal(unpack8(z), null);
  assert.equal(pack8({ n: 1 }), null);
  assert.equal(unpack8(pack8(quant8(new Float32Array(0)))).n, 0);
  assert.equal(unpack8(pack8(quant8(Float32Array.of(-1, 1), 2))).q[0], -127);
});
test('squeezeState and restoreState: the five tables and the recent tokens survive within the cut', () => {
  const mk = (n, f) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * f));
  const snap = { M1: mk(100, 0.3), M2: mk(100, 0.5), S1: mk(100, 0.7), S2: mk(100, 1.1), hist: mk(30, 0.9), filled: 6, recent: Int32Array.of(5, 4, -1) };
  const sq = squeezeState(snap), back = restoreState(sq);
  assert.equal(back.filled, 6); assert.deepEqual(Array.from(back.recent), [5, 4, -1]); assert.ok(back.recent instanceof Int32Array);
  for (const k of ['M1', 'M2', 'S1', 'S2', 'hist']) { assert.equal(back[k].length, snap[k].length); for (let i = 0; i < snap[k].length; i++) assert.ok(Math.abs(back[k][i] - snap[k][i]) < 0.005); }
  assert.equal(squeezeState(null), null);
  assert.equal(squeezeState({ ...snap, M1: [1] }), null);
  assert.equal(restoreState(null), null);
  assert.equal(restoreState({ ...sq, M2: null }), null);
  assert.equal(restoreState({ ...sq, recent: 5 }), null);
  const sb = stateBytes(snap);
  assert.equal(sb.raw, 4 * 430 + 12); assert.equal(sb.packed, 4 * bytes8(100) + bytes8(30) - 0 + 3);
  assert.deepEqual(stateBytes(null), { raw: 0, packed: 0 });
});
test('squeezeParams and restoreParams: named tables back as float64 within the cut; paramBytes counts both', () => {
  const P = { E: { v: Float64Array.from({ length: 100 }, (_, i) => Math.sin(i)), r: 10, c: 10 }, H: { v: Float64Array.from({ length: 20 }, (_, i) => i / 10 - 1), r: 2, c: 10 } };
  const back = restoreParams(squeezeParams(P));
  assert.deepEqual(Object.keys(back), ['E', 'H']);
  assert.ok(back.E.v instanceof Float64Array); assert.equal(back.E.r, 10); assert.equal(back.H.c, 10);
  for (let i = 0; i < 100; i++) assert.ok(Math.abs(back.E.v[i] - P.E.v[i]) < 0.005);
  assert.deepEqual(paramBytes(P), { raw: 480, packed: bytes8(100) + bytes8(20) });
  assert.deepEqual(paramBytes(null), { raw: 0, packed: 0 });
  assert.equal(squeezeParams(null), null); assert.equal(squeezeParams({ E: null }), null); assert.equal(squeezeParams({ E: { v: [1, 2] } }), null);
  assert.equal(squeezeParams({ E: { v: Float64Array.of(NaN) } }), null);
  assert.equal(restoreParams(null), null); assert.equal(restoreParams({ E: null }), null); assert.equal(restoreParams({ E: { p: null } }), null);
});
