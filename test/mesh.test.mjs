import test from 'node:test';
import assert from 'node:assert/strict';
import { WEIGHT, shardOf, split, makeNode, reply, gather, hops, treeBytes } from '../src/mesh.mjs';
import { buildStore } from '../src/store.mjs';
import { mind } from './fixture.mjs';

const { items } = mind();
const books = buildStore(items, { mode: 'pq', k: 8, iters: 3, seed: 1 }).model;

test('shardOf and split: every note goes to exactly one node, the same node every time, spread over the nodes', () => {
  assert.equal(shardOf(5, 4), shardOf(5, 4)); assert.ok(shardOf(5, 4) >= 0 && shardOf(5, 4) < 4);
  assert.notEqual(shardOf(5, 1000, 0), shardOf(5, 1000, 1));
  assert.equal(shardOf(7, 1), 0);
  const parts = split(items, 4, 0);
  assert.equal(parts.length, 4); assert.equal(parts.reduce((a, p) => a + p.length, 0), 24);
  assert.deepEqual(parts.flat().map((x) => x.id).sort((a, b) => a - b), items.map((x) => x.id));
  parts.forEach((p, i) => p.forEach((it) => assert.equal(shardOf(it.id, 4, 0), i)));
  assert.ok(parts.every((p) => p.length >= 1));
  assert.deepEqual(split(items, 4, 0).map((p) => p.length), parts.map((p) => p.length));
  assert.equal(split(null, 4), null); assert.equal(split(items, 0), null); assert.equal(split(items, 1.5), null);
  assert.equal(split(items, 1)[0].length, 24);
});
test('makeNode: a node holds its own share only, a small femto of its own, 12 bytes a note', () => {
  const share = split(items, 3, 0)[1], node = makeNode(1, share, { K: 3, model: books });
  assert.equal(node.i, 1); assert.equal(node.n, share.length); assert.equal(node.store.n, share.length); assert.equal(node.store.model, books);
  assert.equal(node.tinyBytes, 11 + 3 + 3 * 2048); assert.equal(node.bytes.tiny, node.tinyBytes); assert.equal(node.bytes.vectors, share.length * 12);
  assert.equal(node.bytes.books, 12 * (6 + 4 * 2 + 8 * 64)); assert.equal(node.bytes.words, share.reduce((a, it) => a + it.text.length, 0));
  assert.equal(makeNode(0, [], { K: 3, model: books }), null); assert.equal(makeNode(0, null, { K: 3, model: books }), null);
  assert.equal(makeNode(0, share, { K: 3 }), null); assert.equal(makeNode(0, share, { K: 1, model: books }), null);
});
test('reply: a node that holds the note answers in a few words with its topic and how sure; a node that does not holds back', () => {
  const parts = split(items, 3, 0), nodes = parts.map((p, i) => makeNode(i, p, { K: 3, model: books }));
  const target = parts[0][0], q = target.text.split(' ').slice(0, 6).join(' ');
  const r = reply(nodes[0], q);
  assert.equal(r.meaning.intent, 'answer'); assert.equal(r.meaning.topic, 't' + target.topic); assert.equal(r.meaning.cost, 'tiny'); assert.equal(r.id, target.id);
  assert.ok(target.text.includes(r.quote)); assert.ok(r.coverage > 0.5); assert.equal(r.topic, target.topic);
  const none = reply(nodes[0], 'quasar nebula pulsar');
  assert.deepEqual(none.meaning, { intent: 'hold', topic: 't' + none.meaning.topic.slice(1), sure: 'unsure', cost: 'tiny' }); assert.equal(none.id, -1); assert.equal(none.topic, -1); assert.equal(none.coverage, 0); assert.equal(none.quote, '');
  assert.equal(reply(null, 'x'), null); assert.equal(reply(nodes[0], 5), null);
  assert.equal(reply(nodes[0], q).meaning.sure, 'certain');
});
test('gather: the topic by weighted vote, the answer from the surest node (the lower one on a tie), a refusal when every node holds back', () => {
  const a = (topic, sure) => ({ intent: 'answer', topic, sure, cost: 'tiny' }), h = { intent: 'hold', topic: 't0', sure: 'unsure', cost: 'tiny' };
  assert.deepEqual(gather([h, h, h]), { refused: true, topic: '', winner: -1 });
  assert.deepEqual(gather([]), { refused: true, topic: '', winner: -1 });
  assert.deepEqual(gather([h, a('t2', 'likely'), h]), { refused: false, topic: 't2', winner: 1 });
  assert.deepEqual(gather([a('t1', 'maybe'), a('t2', 'certain'), a('t2', 'certain')]), { refused: false, topic: 't2', winner: 1 });
  assert.deepEqual(gather([a('t1', 'maybe'), a('t1', 'maybe'), a('t2', 'certain')]), { refused: false, topic: 't1', winner: 2 });
  assert.deepEqual(gather([a('t1', 'unsure'), a('t2', 'unsure')]), { refused: false, topic: 't1', winner: 0 });
  assert.deepEqual(gather([null, a('t3', 'likely'), 5]), { refused: false, topic: 't3', winner: 1 });
  assert.deepEqual(gather([a('t1', 'bogus')]), { refused: false, topic: 't1', winner: 0 });
  assert.equal(gather(null), null);
  assert.deepEqual(WEIGHT, { unsure: 0, maybe: 1, likely: 2, certain: 3 });
});
test('hops and treeBytes: the levels of a tree, and the bytes per node that stay the same however many nodes', () => {
  assert.equal(hops(1), 1); assert.equal(hops(2), 1); assert.equal(hops(32), 1); assert.equal(hops(33), 2); assert.equal(hops(1024), 2); assert.equal(hops(1025), 3);
  assert.equal(hops(1_000_000_000), 6); assert.equal(hops(16, 4), 2); assert.equal(hops(17, 4), 3);
  assert.equal(hops(8, 2), 3); assert.equal(hops(9, 2), 4); assert.equal(hops(2, 2), 1); assert.equal(hops(0), null); assert.equal(hops(2.5), null); assert.equal(hops(10, 1), null); assert.equal(hops(10, 2.5), null);
  assert.deepEqual(treeBytes(10, 2.4), { total: 26, perNode: 2.4, notes: 2 });
  assert.equal(treeBytes(1_000_000_000, 2.4).perNode, 2.4); assert.equal(treeBytes(1_000_000_000, 2, 5).total, 2_000_000_005);
});
