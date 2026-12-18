import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNGS, ORDER, LAYERS, answerTemplate, record, layersFull, descend, thaw, thawStore, session, sumBytes } from '../src/ladder.mjs';
import { registry, encode, decode } from '../src/template.mjs';
import { buildStore } from '../src/store.mjs';
import { ask as mindAsk, readItems } from '../src/mind.mjs';
import { probe } from '../src/memory.mjs';
import { newWorld } from '../src/plan.mjs';
import { mind } from './fixture.mjs';

const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
const { mind: full, items } = mind();
const pq = buildStore(items, { mode: 'pq', k: 16, iters: 3, seed: 1 }), fl = buildStore(items, { mode: 'full' });

test('the rungs: laptop keeps everything as it is, phone and node cut to int8, only the node drops the big node and the planner', () => {
  assert.deepEqual(ORDER, ['laptop', 'phone', 'node']);
  assert.deepEqual(RUNGS.laptop, { id: 'laptop', title: 'Laptop', k: 0, big: true, world: true, i8: false, tongue: false });
  assert.deepEqual(RUNGS.phone, { id: 'phone', title: 'Phone', k: 256, big: true, world: true, i8: true, tongue: true });
  assert.deepEqual(RUNGS.node, { id: 'node', title: 'Tiny CPU node', k: 64, big: false, world: false, i8: true, tongue: true });
  assert.equal(LAYERS.length, 12);
});
test('answerTemplate and record: an answer is a handful of bits behind a template number', () => {
  const tpl = answerTemplate(8, 300), reg = registry([tpl]);
  assert.deepEqual(tpl.fields.map((f) => [f.k, f.t, f.bits || (f.v ? f.v.length : 0)]), [['rung', 'enum', 4], ['topic', 'uint', 3], ['sure', 'enum', 4], ['escalated', 'flag', 0], ['refused', 'flag', 0], ['note', 'uint', 9], ['coverage', 'uint', 7], ['cost', 'enum', 4]]);
  assert.equal(answerTemplate(2, 0).fields[1].bits, 1); assert.equal(answerTemplate(2, 0).fields[5].bits, 1);
  assert.equal(answerTemplate(9, 511).fields[1].bits, 4); assert.equal(answerTemplate(9, 511).fields[5].bits, 9);
  assert.equal(answerTemplate(9, 512).fields[5].bits, 10);
  const r = record('phone', { topic: 5, p: 0.7, escalated: true, ops: { tiny: 500, big: 30000 } }, { refused: false, id: 211, coverage: 0.834 }, 300);
  assert.deepEqual(r, { rung: 'phone', topic: 5, sure: 'likely', escalated: true, refused: false, note: 211, coverage: 83, cost: 'large' });
  assert.deepEqual(decode(reg, encode(reg, 'answer', r)).rec, r);
  assert.equal(encode(reg, 'answer', r).length, 1 + Math.ceil((2 + 3 + 2 + 1 + 1 + 9 + 7 + 2) / 8));
  assert.deepEqual(record('node', null, null, 10), { rung: 'node', topic: 0, sure: 'unsure', escalated: false, refused: false, note: 0, coverage: 0, cost: 'tiny' });
  assert.deepEqual(record('node', { topic: 1, p: 0.9, escalated: false, ops: { tiny: 100, big: 5 } }, { refused: true, id: -1, coverage: 0 }, 10), { rung: 'node', topic: 1, sure: 'certain', escalated: false, refused: true, note: 0, coverage: 0, cost: 'tiny' });
  assert.equal(record('node', null, { refused: false, id: 11, coverage: 1 }, 10).note, 0);
  assert.equal(record('node', null, { refused: false, id: 10, coverage: 1 }, 10).note, 10);
  assert.equal(record('node', null, { refused: false, id: 3, coverage: 5 }, 10).coverage, 127);
  assert.equal(record('node', { topic: 0, p: 0, ops: { tiny: 10, big: 500000 }, escalated: false }, null, 10).cost, 'tiny');
  assert.equal(record('node', { topic: 0, p: 0, ops: { tiny: 10, big: 500000 }, escalated: true }, null, 10).cost, 'huge');
});
test('layersFull: the mind as it is, layer by layer, in bytes', () => {
  const L = layersFull(full, fl, { wordsBytes: 11, jsonBytes: 22 });
  assert.ok(L.weights > 400_000 && L.weights < 420_000);
  assert.equal(L.state, 4 * (4 * 8192 + 6 * 64) + 4 * 6); assert.equal(L.tiny, (3 * 2048 * 2 + 3 * 2) * 8);
  assert.equal(L.big, 0); assert.equal(L.planner, 0); assert.equal(L.vectors, 24 * 3072); assert.equal(L.books, 0); assert.equal(L.tongue, 0);
  assert.equal(L.notes, items.reduce((a, it) => a + it.text.length, 0)); assert.ok(L.meta > 200 && L.meta < 900);
  assert.equal(L.messages, 11); assert.equal(L.answers, 22);
  const rich = { ...full, big: { bytes: new Uint8Array(77) }, world: { pred: { layers: [{ W: new Float32Array(10), b: new Float32Array(2) }] } } };
  const R = layersFull(rich, fl, { wordsBytes: 0, jsonBytes: 0 });
  assert.equal(R.big, 77); assert.equal(R.planner, 48);
  assert.equal(sumBytes({ a: 1, b: 2 }), 3);
});
test('descend: refused for a rung that is not compressed, a mind that has read nothing, or a store that is not pq', () => {
  assert.ok(descend(full, 'laptop', { store: pq }) === null); assert.ok(descend(full, 'tablet', { store: pq }) === null);
  assert.ok(descend(full, 'node', { store: fl }) === null); assert.ok(descend(full, 'node', {}) === null); assert.ok(descend(full, 'node') === null);
  assert.ok(descend(null, 'node', { store: pq }) === null);
  assert.ok(descend({ ...full, mem: { ...full.mem, snap: null } }, 'node', { store: pq }) === null);
  const d = descend(full, 'phone', { store: pq });
  assert.equal(d.rung, RUNGS.phone); assert.equal(d.art.rung, 'phone'); assert.equal(d.art.store.k, 16); assert.ok(d.art.tongue === null);
});
test('thaw: the artifact comes back as the weave\'s own mind: same topics, same read notes, a memory that carries, a small node that answers the same', () => {
  const art = descend(full, 'node', { store: pq }).art, m = thaw(art);
  assert.deepEqual(m.topics, full.topics); assert.equal(m.items.length, 24); assert.deepEqual(m.readIds, full.readIds); assert.equal(m.mem.chars, full.mem.chars);
  assert.ok(m.big === null); assert.ok(m.world === null);
  const q = 'The granite was seen again at dawn';
  const a = mindAsk(m, q, { force: 'tiny' }), b = mindAsk(full, q, { force: 'tiny' });
  assert.equal(a.topic, b.topic); assert.ok(Math.abs(a.p - b.p) < 0.02);
  const pa = probe(m.mem, q, 'carried'), pb = probe(full.mem, q, 'carried');
  assert.ok(Math.abs(pa.bits - pb.bits) < 0.05); assert.ok(pa.bits < probe(m.mem, q, 'fresh').bits);
  assert.ok(thaw(null) === null); assert.ok(thaw({}) === null);
  assert.ok(thaw({ ...art, tiny: { ...art.tiny, bytes: new Uint8Array(3) } }) === null);
});
test('thaw: a phone mind carries its big node; the small node can keep learning from a note it reads', () => {
  const rich = { ...full, big: null }; mindAsk(rich, 'coral', { force: 'big' });
  const m = thaw(descend(rich, 'phone', { store: pq }).art);
  assert.ok(same(m.big.bytes, rich.big.bytes));
  assert.ok(thaw({ ...descend(rich, 'phone', { store: pq }).art, big: new Uint8Array(3) }) === null);
  const before = m.tiny.W.slice();
  m.items.push({ id: 24, topic: 1, text: 'A shepherd drove the granite flock across the meadow ridge.', source: 'Hill' });
  const r = m.mem.chars;
  readItems(m, [m.items[24]], true);
  assert.ok(m.mem.chars > r); assert.notDeepEqual(Array.from(m.tiny.W), Array.from(before));
});
test('thawStore: the store is the codes the artifact holds, not worked out again', () => {
  const art = descend(full, 'node', { store: pq }).art, st = thawStore(art);
  assert.equal(st.codes, art.store.codes); assert.equal(st.n, 24); assert.equal(st.mode, 'pq');
  assert.ok(thawStore(null) === null); assert.ok(thawStore({}) === null);
});
test('session: the same traffic costs far less by name and in the tongue', () => {
  const reg = registry([answerTemplate(3, 24)]), rec = { rung: 'node', topic: 1, sure: 'likely', escalated: false, refused: false, note: 5, coverage: 80, cost: 'tiny' };
  const s = session([rec, rec], [{ a: 1 }, { a: 2 }, { a: 3 }], () => 'twelve bytes', () => Uint8Array.of(1, 2), reg);
  assert.equal(s.records, 2); assert.equal(s.messages, 3); assert.equal(s.wordsBytes, 36); assert.equal(s.tongueBytes, 6);
  assert.equal(s.templateBytes, 2 * encode(reg, 'answer', rec).length); assert.equal(s.jsonBytes, 2 * JSON.stringify(rec, null, 2).length);
  assert.equal(session([{ bad: 1 }], [], () => '', () => new Uint8Array(0), reg).templateBytes, 0);
});

test('descend refuses, one reason at a time', () => {
  const ok = { store: pq };
  assert.ok(descend(full, 'node', ok) !== null);
  assert.ok(descend({ ...full, mem: null }, 'node', ok) === null); assert.ok(descend({ ...full, mem: { ...full.mem, snap: null } }, 'node', ok) === null);
  assert.ok(descend({ ...full, mem: { ...full.mem, model: { ...full.mem.model, P: null } } }, 'node', ok) === null);
  assert.ok(descend({ ...full, mem: { ...full.mem, snap: { ...full.mem.snap, M1: Float32Array.of(NaN) } } }, 'node', ok) === null);
  assert.ok(descend({ ...full, tiny: { ...full.tiny, W: new Float64Array(3) } }, 'node', ok) === null);
  assert.ok(descend(full, 'node', { store: { ...pq, mode: 'full' } }) === null);
});
test('thaw refuses, one reason at a time; the model keeps its window; the learning state is never below its floor', () => {
  const art = descend(full, 'node', { store: pq }).art;
  assert.ok(thaw({ ...art, mem: { ...art.mem, params: { E: { p: null } } } }) === null);
  assert.ok(thaw({ ...art, mem: { ...art.mem, state: { ...art.mem.state, M1: null } } }) === null);
  assert.ok(thaw({ ...art, tiny: { ...art.tiny, sqrtG: null } }) === null);
  assert.equal(thaw({ ...art, mem: { ...art.mem, cfg: { ...art.mem.cfg, window: null } } }).mem.model.cfg.window, Infinity);
  assert.equal(thaw({ ...art, mem: { ...art.mem, cfg: { ...art.mem.cfg, window: 100 } } }).mem.model.cfg.window, 100);
  const m = thaw(art);
  assert.equal(Math.min(...m.tiny.G), 1e-8); assert.equal(m.tiny.W.length, 3 * 2048); assert.equal(m.tiny.b.length, 3); assert.equal(m.tiny.K, 3); assert.equal(m.tiny.D, 2048);
  assert.equal(m.tiny.seen, full.tiny.seen); assert.deepEqual(Array.from(m.tiny.Gb), Array.from(full.tiny.Gb.map(Math.fround)));
  const rich = { ...full, big: null, world: newWorld(2) }; mindAsk(rich, 'coral', { force: 'big' });
  const p = descend(rich, 'phone', { store: pq }).art;
  assert.ok(thaw({ ...p, world: p.world.slice(0, 2) }) === null);
  assert.ok(thaw({ ...p, world: [{ ...p.world[0], W: null }, p.world[1], p.world[2]] }) === null);
  assert.ok(thaw({ ...p, world: [p.world[0], { ...p.world[1], b: null }, p.world[2]] }) === null);
  assert.ok(thaw(p) !== null);
});
