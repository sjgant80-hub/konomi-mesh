import test from 'node:test';
import assert from 'node:assert/strict';
import { train } from '../vendor/faces/pq.mjs';
import { POOL, FACES, vectorOf, trainingSet, squeezeBooks, restoreBooks, booksBytes, buildStore, storeFromCodes, denseScores, denseTop, ask, footprint } from '../src/store.mjs';
import { bytes8 } from '../src/squeeze.mjs';
import { REFUSAL } from '../src/ground.mjs';

const W = ['coral', 'reef', 'shell', 'tide', 'moon', 'river', 'stone', 'forest', 'harbor', 'lantern', 'meadow', 'glacier'];
const ITEMS = W.map((w, i) => ({ id: i, topic: i % 3, source: 'Book ' + (i % 3), text: `The ${w}wood stood by the ${w}stream. Nobody visited the ${w}bridge in winter. Every ${w}path led to ${w}hollow, where ${w}keepers waited quietly.` }));

test('constants and vectorOf: ten candidates a side, twelve faces, a text with no usable word gets the first axis', () => {
  assert.equal(POOL, 10); assert.equal(FACES, 12);
  const v = vectorOf('the of'); assert.equal(v.length, 768); assert.equal(v[0], 1); assert.equal(v[1], 0);
  assert.notEqual(vectorOf('coral reef')[0], 1);
});
test('trainingSet: every note and every sentence of four words or more, taken evenly when over the cap', () => {
  assert.equal(trainingSet(ITEMS.slice(0, 1)).length, 1 + 2);
  assert.equal(trainingSet([{ text: 'one two.' }]).length, 1);
  assert.equal(trainingSet(ITEMS).length, 12 * 3);
  const cut = trainingSet(ITEMS, 10); assert.equal(cut.length, 10);
  const all = trainingSet(ITEMS, 1000); assert.deepEqual(Array.from(cut[0]), Array.from(all[0])); assert.deepEqual(Array.from(cut[5]), Array.from(all[Math.floor(5 * 36 / 10)]));
});
test('squeezeBooks and restoreBooks: the books as int8 blocks and back; booksBytes is what they cost', () => {
  const m = { shape: { dim: 768, faces: 12, k: 4 }, books: Array.from({ length: 12 }, (_, f) => Float32Array.from({ length: 4 * 64 }, (_, i) => Math.sin(i + f))) };
  const sq = squeezeBooks(m), back = restoreBooks(sq);
  assert.deepEqual(back.shape, m.shape);
  for (let f = 0; f < 12; f++) for (let i = 0; i < 256; i++) assert.ok(Math.abs(back.books[f][i] - m.books[f][i]) < 0.005);
  assert.equal(booksBytes({ dim: 768, faces: 12, k: 256 }), 12 * bytes8(256 * 64, 256));
  assert.equal(squeezeBooks(null), null); assert.equal(squeezeBooks({ books: [Float32Array.of(NaN)] }), null); assert.equal(restoreBooks(null), null); assert.equal(restoreBooks({ shape: {}, books: [null] }), null);
});
test('a full store holds 768 float32 numbers a note and answers with a quotation', () => {
  const st = buildStore(ITEMS, { mode: 'full' });
  assert.equal(st.mode, 'full'); assert.equal(st.n, 12); assert.equal(st.flat.length, 12 * 768);
  assert.deepEqual(footprint(st), { vectors: 12 * 3072, books: 0, words: ITEMS.reduce((a, it) => a + it.text.length, 0) });
  const a = ask(st, 'lanternwood lanternstream lanternbridge');
  assert.equal(a.refused, false); assert.equal(a.id, 9); assert.equal(a.topic, 0); assert.equal(a.source, 'Book 0');
    assert.ok(ITEMS[9].text.includes(a.quote)); assert.equal(a.answer, '“' + a.quote + '” (Book 0)');
  assert.ok(a.cands.includes(9)); assert.ok(a.coverage > 0.5);
  assert.deepEqual(denseTop(st, ITEMS[4].text, 1), [4]);
  assert.equal(denseScores(st, ITEMS[4].text).length, 12);
});
test('a refusal for a question the notes cannot answer, and for no question at all', () => {
  const st = buildStore(ITEMS, { mode: 'full' });
  for (const q of ['quasar nebula pulsar', 'lanternwood quasar nebula pulsar galaxy', '', 'the of']) { const a = ask(st, q); assert.equal(a.refused, true); assert.equal(a.answer, REFUSAL); assert.equal(a.quote, ''); assert.equal(a.id, -1); assert.equal(a.topic, -1); assert.equal(a.source, ''); assert.equal(a.coverage, 0); }
  assert.equal(ask(null, 'x'), null); assert.equal(ask(st, 5), null);
  assert.equal(ask(buildStore([{ id: 0, topic: 0, text: 'lone lantern note here' }], { mode: 'full' }), 'lantern').source, '');
  assert.equal(ask(buildStore([{ id: 0, topic: 0, text: 'lone lantern note here' }], { mode: 'full' }), 'lantern').answer, '“lone lantern note here” (note 0)');
});
test('the dense and the word retriever each work alone, and both together', () => {
  const st = buildStore(ITEMS, { mode: 'full' });
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge', { dense: false }).id, 9);
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge', { lexical: false }).id, 9);
  const both = ask(st, 'lanternwood lanternstream lanternbridge'), lex = ask(st, 'lanternwood lanternstream lanternbridge', { dense: false }), den = ask(st, 'lanternwood lanternstream lanternbridge', { lexical: false });
  assert.ok(both.cands.length > Math.max(lex.cands.length, den.cands.length) || both.cands.length >= lex.cands.length);
  assert.equal(ask(st, 'lanternwood', { dense: false, lexical: false }).refused, true);
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge', { n: 1, minCoverage: 1 }).id, 9);
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge quasar', { minCoverage: 0.75 }).refused, false);
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge quasar', { minCoverage: 0.8 }).refused, true);
});
test('a pq store holds 12 bytes a note, the books as int8, and finds the same note by its codes', () => {
  const st = buildStore(ITEMS, { mode: 'pq', k: 16, iters: 4, seed: 2 });
  assert.equal(st.mode, 'pq'); assert.equal(st.codes.length, 12 * 12); assert.equal(st.model.shape.k, 16); assert.equal(st.model.books.length, 12);
  const f = footprint(st);
  assert.equal(f.vectors, 144); assert.equal(f.books, 12 * bytes8(16 * 64, 256)); assert.equal(f.words, ITEMS.reduce((a, it) => a + it.text.length, 0));
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge').id, 9);
  assert.equal(ask(st, 'lanternwood lanternstream lanternbridge', { dense: false }).id, 9);
  assert.equal(denseScores(st, 'lanternwood').length, 12);
  assert.deepEqual(denseTop(st, 'lanternwood lanternstream', 3).length, 3);
  const given = buildStore(ITEMS.slice(0, 4), { mode: 'pq', model: st.model });
  assert.equal(given.model, st.model); assert.equal(given.codes.length, 48);
});
test('a store is refused for bad input, never an exception', () => {
  assert.equal(buildStore([], { mode: 'full' }), null); assert.equal(buildStore(null), null); assert.equal(buildStore(ITEMS, { mode: 'zip' }), null);
  assert.equal(denseScores(null, 'x'), null); assert.deepEqual(denseTop(null, 'x'), []); assert.equal(footprint(null), null);
  assert.equal(buildStore([{ id: 0, text: 'ok words here' }, null], { mode: 'full' }).n, 2);
});
test('the books a pq store searches are the int8 ones: what the file will hold, not the floats they were learned as', () => {
  const st = buildStore(ITEMS, { mode: 'pq', k: 16, iters: 4, seed: 2 }), learned = train(trainingSet(ITEMS, 1800), { dim: 768, faces: 12, k: 16 }, 4, 2), want = restoreBooks(squeezeBooks(learned));
  for (const f of [0, 3, 11]) assert.deepEqual(Array.from(st.model.books[f]), Array.from(want.books[f]));
  assert.notDeepEqual(Array.from(st.model.books[3]), Array.from(learned.books[3]));
  assert.equal(buildStore(ITEMS, { mode: 'pq', k: 300 }), null); assert.equal(buildStore(ITEMS, { mode: 'pq', k: 0 }), null);
});
test('trainingSet takes at most max points, evenly, and all of them when there are fewer', () => {
  const all = trainingSet(ITEMS, 1000);
  assert.equal(trainingSet(ITEMS, 36).length, 36); assert.deepEqual(Array.from(trainingSet(ITEMS, 36)[7]), Array.from(all[7]));
  assert.equal(trainingSet(ITEMS, 37).length, 36); assert.equal(trainingSet(ITEMS, 35).length, 35);
  assert.deepEqual(Array.from(trainingSet(ITEMS, 35)[34]), Array.from(all[Math.floor(34 * 36 / 35)]));
});
test('storeFromCodes: the store whose codes are the ones given, refused when anything does not fit', () => {
  const st = buildStore(ITEMS, { mode: 'pq', k: 16, iters: 4, seed: 2 }), back = storeFromCodes(ITEMS, st.model, st.codes);
  assert.equal(back.codes, st.codes); assert.equal(back.model, st.model); assert.equal(back.n, 12); assert.equal(back.mode, 'pq');
  assert.equal(ask(back, 'lanternwood lanternstream lanternbridge').id, 9);
  assert.equal(storeFromCodes(null, st.model, st.codes), null); assert.equal(storeFromCodes([], st.model, st.codes), null); assert.equal(storeFromCodes(ITEMS, null, st.codes), null);
  assert.equal(storeFromCodes(ITEMS, st.model, null), null); assert.equal(storeFromCodes(ITEMS, st.model, [1, 2]), null); assert.equal(storeFromCodes(ITEMS, st.model, st.codes.subarray(1)), null);
  assert.equal(storeFromCodes(ITEMS, st.model, new Uint8Array(145)), null);
});
test('the two retrievers are read alternately, the longer one carrying on alone', () => {
  const st = buildStore(ITEMS, { mode: 'full' });
  const a = ask(st, 'lanternwood lanternstream lanternbridge', { n: 3 });
  assert.deepEqual(a.cands.slice(0, 2), [9, 9]);
  assert.deepEqual(ask(st, 'lanternwood', { dense: false }).cands, [9]);
  assert.equal(ask(st, 'lanternwood', { lexical: false }).cands.length, 10);
});
