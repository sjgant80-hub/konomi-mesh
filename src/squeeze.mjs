// squeeze.mjs — the compression engine's numbers layer: the FemtoLLM int8 tier applied to any run of weights.
//   Thomas Frumkin's FemtoLLM keeps a model as 8-bit integers with a scale: that is what lets a whole model sit in 4 MB on a CPU. The same cut is made here
//   to every table of numbers the mind carries: a run of floats is cut into blocks, each block keeps one 32-bit scale and one signed byte a number.
//   quant8(a, block)   → { n, block, scales: Float32Array, q: Int8Array } · dequant8(p) → Float32Array
//   pack8(p) → bytes ([n u32][block u16][scales f32…][q i8…]) · unpack8(bytes) → p
//   bytes8(n, block) → what a run of n numbers costs packed · rawBytes(n, width) → what it costs as it was
//   squeezeState(snap) / restoreState(sq) → the memory's carried state (fast weights, momentum, history) cut to int8 and back
//   squeezeParams(P) / restoreParams(sq) → a text model's named tables cut to int8 and back
// The cut is lossy on purpose and the loss is MEASURED elsewhere (bits per character; routing; recall), never assumed. Pure and total: a bad input yields null.
export const BLOCK = 64;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isRun = (a) => ArrayBuffer.isView(a) && !(a instanceof DataView) && typeof a.length === 'number';

/** quant8(a, block) → the run as int8 blocks; null for a bad run or block */
export function quant8(a, block = BLOCK) {
  if (!isRun(a)) return null;
  if (!Number.isInteger(block)) return null;
  if (block < 1) return null;
  if (block > 65535) return null;
  const n = a.length, nb = Math.ceil(n / block);
  let bad = false;
  const scales = Float32Array.from({ length: nb }, (_, b) => {
    let m = 0;
    for (let i = b * block; i < Math.min(n, (b + 1) * block); i++) { if (isNum(a[i])) m = Math.max(m, Math.abs(a[i])); else bad = true; }
    return Math.fround(m / 127);
  });
  if (bad) return null;
  const q = Int8Array.from(a, (x, i) => Math.max(-127, Math.min(127, Math.round(x / (scales[Math.floor(i / block)] || 1)))));
  return { n, block, scales, q };
}

/** dequant8(p) → Float32Array, or null when p is not whole */
export function dequant8(p) {
  if (!p) return null;
  if (!(p.scales instanceof Float32Array)) return null;
  if (!(p.q instanceof Int8Array)) return null;
  if (!Number.isInteger(p.block)) return null;
  if (p.block < 1) return null;
  if (p.q.length !== p.n) return null;
  if (p.scales.length !== Math.ceil(p.n / p.block)) return null;
  return Float32Array.from(p.q, (x, i) => x * p.scales[Math.floor(i / p.block)]);
}

/** bytes8(n, block) → the bytes of n numbers packed (the header, one scale a block, one byte a number) */
export const bytes8 = (n, block = BLOCK) => 6 + 4 * Math.ceil(n / block) + n;
/** rawBytes(n, width) → the bytes of n numbers as they were (width 4 for float32, 8 for float64) */
export const rawBytes = (n, width = 4) => n * width;

/** pack8(p) → bytes */
export function pack8(p) {
  if (!dequant8(p)) return null;
  const out = new Uint8Array(bytes8(p.n, p.block)), dv = new DataView(out.buffer);
  dv.setUint32(0, p.n, true); dv.setUint16(4, p.block, true);
  out.set(new Uint8Array(p.scales.buffer, p.scales.byteOffset, p.scales.byteLength), 6);
  out.set(new Uint8Array(p.q.buffer, p.q.byteOffset, p.q.byteLength), 6 + 4 * p.scales.length);
  return out;
}

/** unpack8(bytes) → p, or null when the bytes are not a whole pack */
export function unpack8(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (bytes.length < 6) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = dv.getUint32(0, true), block = dv.getUint16(4, true);
  if (block < 1) return null;
  if (bytes.length !== bytes8(n, block)) return null;
  const nb = Math.ceil(n / block);
  return { n, block, scales: Float32Array.from({ length: nb }, (_, i) => dv.getFloat32(6 + 4 * i, true)), q: new Int8Array(bytes.slice(6 + 4 * nb, 6 + 4 * nb + n).buffer) };
}

const STATE = ['M1', 'M2', 'S1', 'S2', 'hist'];
/** squeezeState(snap) → the memory's carried state, int8 (null for no state) */
export function squeezeState(snap) {
  if (!snap) return null;
  const out = { filled: snap.filled, recent: Array.from(snap.recent) };
  for (const k of STATE) { const p = quant8(snap[k]); if (!p) return null; out[k] = p; }
  return out;
}
/** restoreState(sq) → a state the memory can carry on from, or null */
export function restoreState(sq) {
  if (!sq || !Array.isArray(sq.recent)) return null;
  const out = { filled: sq.filled, recent: Int32Array.from(sq.recent) };
  for (const k of STATE) { const v = dequant8(sq[k]); if (!v) return null; out[k] = v; }
  return out;
}
/** stateBytes(snap) → { raw, packed } for a carried state: float32 as it was, int8 blocks as squeezed */
export function stateBytes(snap) {
  if (!snap) return { raw: 0, packed: 0 };
  let raw = 0, packed = 0;
  for (const k of STATE) { raw += rawBytes(snap[k].length, 4); packed += bytes8(snap[k].length); }
  return { raw: raw + 4 * snap.recent.length, packed: packed + snap.recent.length };
}

/** squeezeParams(P) → every table of a model's named parameters ({ name: { v, r, c } }) as int8 blocks */
export function squeezeParams(P) {
  if (!P || typeof P !== 'object') return null;
  const out = {};
  for (const [name, t] of Object.entries(P)) {
    if (!t || !isRun(t.v)) return null;
    const p = quant8(Float32Array.from(t.v));
    if (!p) return null;
    out[name] = { p, r: t.r, c: t.c };
  }
  return out;
}
/** restoreParams(sq) → { name: { v: Float64Array, r, c } }, the shape a text model keeps, or null */
export function restoreParams(sq) {
  if (!sq || typeof sq !== 'object') return null;
  const out = {};
  for (const [name, t] of Object.entries(sq)) {
    const v = t && dequant8(t.p);
    if (!v) return null;
    out[name] = { v: Float64Array.from(v), r: t.r, c: t.c };
  }
  return out;
}
/** paramBytes(P) → { raw, packed } for named tables: float32 as shipped, int8 blocks as squeezed */
export function paramBytes(P) {
  let raw = 0, packed = 0;
  for (const t of Object.values(P || {})) { raw += rawBytes(t.v.length, 4); packed += bytes8(t.v.length); }
  return { raw, packed };
}
