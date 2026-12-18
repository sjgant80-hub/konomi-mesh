// embed.mjs — a text becomes 768 numbers, with no model and no download: the words, the word pairs and the letter triples of the text are each
// hashed to one of 768 places with a sign, counted on a log scale, and the result is made unit length. Texts that share words and phrases point the
// same way. This is the "memory vector" the compression engine shrinks: 768 numbers (3,072 bytes) a note, down to 12 bytes in LIGHT.
// Pure and total: a bad input yields null, never an exception.
import { terms } from './ground.mjs';

export const DIM = 768;
// FNV-1a over the UTF-16 units of s, seeded: a stable 32-bit hash on every machine
export function hash32(s, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const PAIR = 0.5, TRIPLE = 0.25;

/** features(text) → [[feature string, weight], …] — each word, each pair of neighbouring words, each letter triple inside a word of five letters or more */
export function features(text) {
  const t = terms(text), out = [];
  for (let i = 0; i < t.length; i++) {
    out.push([t[i], 1]);
    if (i + 1 < t.length) out.push([t[i] + ' ' + t[i + 1], PAIR]);
    if (t[i].length >= 5) for (let j = 0; j + 3 <= t[i].length; j++) out.push(['#' + t[i].slice(j, j + 3), TRIPLE]);
  }
  return out;
}

/** embed(text) → Float32Array(768), unit length; null when the text holds no word the memory can use */
export function embed(text) {
  const f = features(text);
  if (!f.length) return null;
  const sum = new Float64Array(DIM), seen = new Map();
  for (const [s, w] of f) seen.set(s, (seen.get(s) || 0) + w);
  for (const [s, w] of seen) {
    const h = hash32(s), sign = hash32(s, 0x9747b28c) & 1 ? -1 : 1;
    sum[h % DIM] += sign * (1 + Math.log(1 + w));
  }
  let n = 0;
  for (const x of sum) n += x * x;
  n = Math.sqrt(n);
  return n === 0 ? null : Float32Array.from(sum, (x) => x / n);
}

/** cosine(a, b) → the cosine of two vectors of the same length (0 when either has no length) */
export function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x > 0 && y > 0 ? s / Math.sqrt(x * y) : 0;
}
