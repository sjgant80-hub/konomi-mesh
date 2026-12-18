// store.mjs — the mind's recall store: the user's notes, each with a memory vector, searched two ways at once (by meaning and by words) and answered with
// a quotation or a refusal. It exists in two shapes that give the same kind of answer:
//   mode 'full'  every note's vector as it is: 768 float32 numbers, 3,072 bytes a note
//   mode 'pq'    every note's vector as 12 bytes (the twelve-faces cut: 12 faces of 64 numbers, a book of k codewords for each face, the books kept as int8):
//                the search reads the codes without decoding them
// The notes' words are kept either way and the word index is rebuilt on load, so it is never a stored cost. What the cut does to recall is measured in the
// claims (vectors alone, and the whole turn), not assumed. Pure and total: a bad input yields null, never an exception.
import { embed, DIM } from './embed.mjs';
import { buildIndex, search, rank, quoteOf, terms, sentences, REFUSAL } from './ground.mjs';
import { quant8, dequant8, bytes8 } from './squeeze.mjs';
import { train, encode as pqEncode } from '../vendor/faces/pq.mjs';
import { table, scores, topK } from '../vendor/faces/search.mjs';

export const POOL = 10;
export const FACES = 12;
const unit0 = () => { const v = new Float32Array(DIM); v[0] = 1; return v; };
/** vectorOf(text) → the unit vector of a text; a text with no usable word gets the first axis (it still has a place, and it matches nothing) */
export const vectorOf = (text) => embed(text) || unit0();

/** trainingSet(items, max) → the vectors the books are learned from: every note and, to give the books more than one point per note, the notes' own
 *  sentences of four words or more; at most max, taken evenly */
export function trainingSet(items, max = 1800) {
  const pts = [];
  for (const it of items) { pts.push(vectorOf(it.text)); for (const s of sentences(it.text)) if (terms(s).length >= 4) { const v = embed(s); if (v) pts.push(v); } }
  const step = Math.max(1, pts.length / max);
  return Array.from({ length: Math.min(max, pts.length) }, (_, i) => pts[Math.floor(i * step)]);
}

/** squeezeBooks(model) → the books as int8 blocks, and restoreBooks(sq) → a model whose books are what the int8 holds (what the search really reads) */
export function squeezeBooks(model) {
  if (!model || !Array.isArray(model.books)) return null;
  const books = model.books.map((b) => quant8(b, 256));
  return books.some((b) => !b) ? null : { shape: { ...model.shape }, books };
}
export function restoreBooks(sq) {
  if (!sq || !Array.isArray(sq.books)) return null;
  const books = sq.books.map((b) => dequant8(b));
  return books.some((b) => !b) ? null : { shape: { ...sq.shape }, books };
}
/** booksBytes(shape) → the bytes of the books as int8 blocks */
export const booksBytes = (shape) => shape.faces * bytes8(shape.k * (shape.dim / shape.faces), 256);

/** buildStore(items, { mode, k, iters, seed, model }) → the store over items [{ id, text, topic, source }]; model: books already learned (a mesh node is given them) */
export function buildStore(items, { mode = 'full', k = 256, iters = 10, seed = 1, model = null, maxTrain = 1800 } = {}) {
  if (!Array.isArray(items) || !items.length || !['full', 'pq'].includes(mode)) return null;
  const vecs = items.map((it) => vectorOf(it && it.text));
  const index = buildIndex(items), st = { mode, items, index, n: items.length };
  if (mode === 'full') { st.flat = new Float32Array(items.length * DIM); vecs.forEach((v, i) => st.flat.set(v, i * DIM)); return st; }
  const shape = { dim: DIM, faces: FACES, k };
  let m = model;
  if (!m) { const t = train(trainingSet(items, maxTrain), shape, iters, seed); m = t && restoreBooks(squeezeBooks(t)); }
  if (!m) return null;
  st.model = m; st.codes = new Uint8Array(items.length * FACES);
  vecs.forEach((v, i) => st.codes.set(pqEncode(v, m), i * FACES));
  return st;
}

/** storeFromCodes(items, model, codes) → the pq store whose codes are the ones given (read back from a file), not worked out again */
export function storeFromCodes(items, model, codes) {
  if (!Array.isArray(items)) return null;
  if (!items.length) return null;
  if (!model) return null;
  if (!(codes instanceof Uint8Array)) return null;
  if (codes.length !== items.length * FACES) return null;
  return { mode: 'pq', items, index: buildIndex(items), n: items.length, model, codes };
}

/** denseScores(store, text) → one score per note, from the store's own vectors (full: cosine; pq: the sum of 12 lookups) */
export function denseScores(st, text) {
  if (!st) return null;
  const q = vectorOf(text);
  if (st.mode === 'full') {
    return Float32Array.from({ length: st.n }, (_, p) => { let s = 0; for (let i = 0; i < DIM; i++) s += q[i] * st.flat[p * DIM + i]; return s; });
  }
  const t = table(q, st.model);
  return t && scores(t, st.codes, FACES);
}
/** denseTop(store, text, k) → the k notes whose vectors are nearest the text, best first */
export function denseTop(st, text, k = POOL) {
  const sc = denseScores(st, text);
  return sc ? topK(sc, k) : [];
}

/** ask(store, question, { n, minCoverage, dense, lexical }) → the answer: a quotation from the best note that covers the question, or the refusal.
 *  { refused, answer, quote, id, topic, source, coverage, cands } — `answer` is the sentence in quotation marks with the note named, or the refusal */
export function ask(st, question, { n = 5, minCoverage = 0.5, dense = true, lexical = true } = {}) {
  if (!st || typeof question !== 'string') return null;
  const dn = dense ? denseTop(st, question, POOL) : [], lx = lexical ? search(st.index, question, POOL).map((h) => h.i) : [];
  const order = dn.flatMap((d, i) => (i < lx.length ? [d, lx[i]] : [d])).concat(lx.slice(dn.length));
  const cands = order.map((i) => ({ i, id: st.items[i].id, topic: st.items[i].topic, source: st.items[i].source, text: st.items[i].text }));
  const top = rank(question, cands, { n, minCoverage });
  if (!top.length) return { refused: true, answer: REFUSAL, quote: '', id: -1, topic: -1, source: '', coverage: 0, cands: order.map((i) => st.items[i].id) };
  const b = top[0], quote = quoteOf(b.text, question);
  return { refused: false, answer: '“' + quote + '” (' + (b.source || 'note ' + b.id) + ')', quote, id: b.id, topic: b.topic, source: b.source || '', coverage: b.coverage, cands: order.map((i) => st.items[i].id) };
}

/** footprint(store) → the bytes the store takes at rest, by part: the vectors (or the codes and the books) and the notes' words */
export function footprint(st) {
  if (!st) return null;
  const words = st.items.reduce((a, it) => a + new TextEncoder().encode(it.text).length, 0);
  if (st.mode === 'full') return { vectors: st.n * DIM * 4, books: 0, words };
  return { vectors: st.n * FACES, books: booksBytes(st.model.shape), words };
}
