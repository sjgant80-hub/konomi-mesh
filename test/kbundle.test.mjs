import test from 'node:test';
import assert from 'node:assert/strict';
import { MAGIC, sections, toKmind, fromKmind, layerSizes } from '../src/kbundle.mjs';
import { descend, thaw, thawStore } from '../src/ladder.mjs';
import { buildStore, ask } from '../src/store.mjs';
import { mind } from './fixture.mjs';
import { ask as mindAsk } from '../src/mind.mjs';
import { newWorld } from '../src/plan.mjs';

// byte for byte, without the diff a failed deepEqual builds of two large arrays (a failing run of a mutant once took 9 GB of memory to print it)
const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
const { mind: full, items } = mind();
const store = buildStore(items, { mode: 'pq', k: 16, iters: 3, seed: 1 });
const tongue = { signs: { intent: { ask: [1, 0] } }, nests: {} };
const { art } = descend(full, 'node', { store, tongue });
const bytes = toKmind(art);
function fresh() { const m = { ...full, big: null, world: newWorld(2) }; mindAsk(m, 'coral reef', { force: 'big' }); return m; }

test('the file starts with its magic, holds the sections in order and ends with a SHA-256 of all before it', () => {
  assert.deepEqual(Array.from(bytes.subarray(0, 4)), MAGIC);
  assert.equal(bytes[4], 11);
  const names = sections(art).map(([n]) => n);
  assert.deepEqual(names, ['meta', 'notes', 'weights', 'state', 'tiny', 'tinyG', 'big', 'planner', 'books', 'codes', 'tongue']);
  const total = 5 + sections(art).reduce((a, [n, b]) => a + 1 + n.length + 4 + b.length, 0) + 32;
  assert.equal(bytes.length, total);
});
test('the whole artifact comes back exactly: every layer, byte for byte', () => {
  const back = fromKmind(bytes);
  assert.ok(same(toKmind(back), bytes));
  assert.equal(back.rung, 'node'); assert.equal(back.K, 3); assert.deepEqual(back.topics, ['Sea', 'Hill', 'Town']);
  assert.deepEqual(back.items, art.items);
  assert.deepEqual(back.tongue, tongue);
  assert.ok(back.big === null); assert.ok(back.world === null);
  assert.ok(same(back.tiny.bytes, art.tiny.bytes)); assert.ok(same(back.store.codes, art.store.codes));
  assert.deepEqual(back.readIds, art.readIds); assert.equal(back.spent, art.spent); assert.equal(back.mem.chars, art.mem.chars);
});
test('a phone-rung file also carries the big node and the planner, and they thaw into the mind', () => {
  const rich = fresh();
  const d = descend(rich, 'phone', { store });
  assert.ok(same(d.art.big, rich.big.bytes)); assert.equal(d.art.world.length, 3);
  const file = toKmind(d.art), back = fromKmind(file);
  assert.ok(same(toKmind(back), file));
  assert.equal(layerSizes(file).big, rich.big.bytes.length); assert.ok(layerSizes(file).planner > 6000);
  const m = thaw(back);
  assert.ok(same(m.big.bytes, rich.big.bytes));
  assert.ok(Math.abs(m.world.pred.layers[1].W[7] - rich.world.pred.layers[1].W[7]) < 0.02);
  assert.ok(descend(full, 'laptop', { store }) === null);
  assert.ok(descend(rich, 'node', { store }).art.big === null); assert.ok(descend(rich, 'node', { store }).art.world === null);
});
test('a changed byte, a cut file, a wrong magic and a wrong number of sections are all refused', () => {
  for (const at of [0, 4, 6, 100, Math.floor(bytes.length / 2), bytes.length - 40, bytes.length - 1]) { const z = bytes.slice(); z[at] ^= 1; assert.ok(fromKmind(z) === null, 'byte ' + at); }
  assert.ok(fromKmind(bytes.subarray(0, bytes.length - 1)) === null); assert.ok(fromKmind(bytes.subarray(0, 20)) === null);
  assert.ok(fromKmind(new Uint8Array(0)) === null); assert.ok(fromKmind(null) === null); assert.ok(fromKmind('KMN1') === null);
  assert.ok(fromKmind(new Uint8Array(40)) === null);
  assert.ok(toKmind({}) === null); assert.ok(sections(null) === null);
});
test('layerSizes: the bytes of each layer are the lengths of its sections', () => {
  const L = layerSizes(bytes), S = Object.fromEntries(sections(art));
  assert.deepEqual(L, { weights: S.weights.length, state: S.state.length, tiny: S.tiny.length + S.tinyG.length, big: 0, planner: 0, vectors: S.codes.length, books: S.books.length, tongue: S.tongue.length, notes: S.notes.length, meta: S.meta.length, file: bytes.length });
  assert.deepEqual(layerSizes(art), L);
  assert.ok(layerSizes(new Uint8Array(3)) === null); assert.ok(layerSizes({}) === null);
  assert.equal(L.vectors, 24 * 12);
});
test('the file thaws into a mind that answers exactly as the artifact\'s own mind does, and its store finds notes', () => {
  const a = thaw(art), b = thaw(fromKmind(bytes));
  assert.ok(same(b.tiny.W, a.tiny.W)); assert.ok(same(b.mem.snap.M1, a.mem.snap.M1));
  const st = thawStore(fromKmind(bytes));
  assert.equal(ask(st, 'coral reef harbor').refused, false);
  assert.equal(ask(st, 'coral reef harbor').id, ask(thawStore(art), 'coral reef harbor').id);
});

// ---- a file with one section made wrong, its hash made right again: the structure has to refuse it, not the hash
import { sha256 } from '../vendor/light/sha256.mjs';
import { bytes8 } from '../src/squeeze.mjs';
const assemble = (secs, count = secs.length) => {
  const te = new TextEncoder(), parts = [Uint8Array.from(MAGIC), Uint8Array.of(count)];
  for (const [name, b] of secs) { const n = te.encode(name), len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, b.length, true); parts.push(Uint8Array.of(n.length), n, len, b); }
  const body = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { body.set(p, o); o += p.length; }
  const out = new Uint8Array(body.length + 32); out.set(body); out.set(sha256(body), body.length); return out;
};
const redo = (a, name, fn) => assemble(sections(a).map(([n, b]) => [n, n === name ? fn(b) : b]));
const longer = (b) => Uint8Array.from([...b, 7]), shorter = (b) => b.subarray(0, b.length - 1);
test('a file put together again from its own sections is the same file', () => { assert.ok(same(assemble(sections(art)), bytes)); });
test('a section too long or too short is refused by the structure, hash and all', () => {
  for (const name of ['weights', 'state', 'tinyG', 'books', 'codes', 'tongue']) {
    assert.ok(fromKmind(redo(art, name, longer)) === null, name + ' longer'); assert.ok(fromKmind(redo(art, name, shorter)) === null, name + ' shorter');
    assert.equal(layerSizes(redo(art, name, longer)) === null, false, 'the hash is right, so the sizes read: ' + name);
  }
  assert.ok(fromKmind(redo(art, 'meta', () => new Uint8Array(3))) === null); assert.ok(fromKmind(redo(art, 'notes', () => new Uint8Array(3))) === null);
  assert.equal(fromKmind(redo(art, 'tiny', longer)) === null, false);
});
test('a count that says more sections than there are, or fewer, is refused; a section that runs past the end is refused', () => {
  const secs = sections(art);
  assert.ok(fromKmind(assemble(secs, secs.length + 1)) === null); assert.ok(layerSizes(assemble(secs, secs.length + 1)) === null);
  assert.ok(fromKmind(assemble(secs, secs.length - 1)) === null);
  const cut = assemble(secs); const lie = cut.slice(0, cut.length - 32); lie[5 + 1 + 4] = 99; // the first section's name length
  const fixed = new Uint8Array(lie.length + 32); fixed.set(lie); fixed.set(sha256(lie), lie.length);
  assert.ok(fromKmind(fixed) === null); assert.ok(layerSizes(fixed) === null);
  assert.ok(fromKmind(Uint8Array.of(0x4b, 0x4d, 0x4e, 0x31)) === null); assert.ok(layerSizes(Uint8Array.from(MAGIC)) === null);
});
test('a tiny-node section that is not a pack, or a pack with the wrong learning state, is refused', () => {
  assert.ok(fromKmind(redo(art, 'tinyG', () => new Uint8Array(12))) === null);
  const G = Object.fromEntries(sections(art)).tinyG, bad = G.slice(); bad[4] = 0; bad[5] = 0;
  assert.ok(fromKmind(redo(art, 'tinyG', () => bad)) === null);
});
test('a planner whose first or second table is not a pack is refused; a planner on a file that says it has none is refused', () => {
  const rich = fresh(), d = descend(rich, 'phone', { store }), file = toKmind(d.art), L0 = d.art.world[0];
  const first = Object.fromEntries(sections(d.art)).planner.slice(), second = first.slice();
  first[4] = 0; first[5] = 0;
  const at = bytes8(L0.W.n, L0.W.block); second[at + 4] = 0; second[at + 5] = 0;
  assert.ok(fromKmind(redo(d.art, 'planner', () => first)) === null); assert.ok(fromKmind(redo(d.art, 'planner', () => second)) === null);
  assert.ok(fromKmind(file) !== null);
  assert.ok(fromKmind(redo(art, 'planner', () => Uint8Array.of(1))) === null);
});
