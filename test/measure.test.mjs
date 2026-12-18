import test from 'node:test';
import assert from 'node:assert/strict';
import { routeAcc, recallRun, groundedShare, vectorRecall, familiarityGain, continueGain } from '../src/measure.mjs';
import { buildStore } from '../src/store.mjs';
import { makeQuiz, grade } from '../src/quiz.mjs';
import { mind } from './fixture.mjs';

const { mind: full, items } = mind();
const fl = buildStore(items, { mode: 'full' }), pq = buildStore(items, { mode: 'pq', k: 16, iters: 3, seed: 1 });

test('routeAcc: how often the mind names the topic of notes, with the gate or with one node forced', () => {
  const held = items.slice(0, 6);
  const r = routeAcc(full, held, 'tiny');
  assert.equal(r.n, 6); assert.ok(r.acc >= 0.5); assert.equal(r.escalated, 0);
  assert.equal(routeAcc(full, held, 'big').escalated, 1);
  const g = routeAcc(full, items.slice(0, 3));
  assert.equal(g.n, 3); assert.ok(g.escalated >= 0 && g.escalated <= 1);
  assert.equal(routeAcc(full, [], 'tiny'), null); assert.equal(routeAcc(null, held), null); assert.equal(routeAcc(full, null), null);
  assert.equal(routeAcc({ ...full, readIds: [] }, held, 'tiny'), null);
});
test('recallRun and groundedShare: every answer of a store quotes its note word for word or refuses', () => {
  const qz = makeQuiz(items, { seed: 2, perKind: 3, other: 'quasar nebula pulsar galaxy cosmos orbital' });
  const ans = recallRun(fl, qz);
  assert.equal(ans.length, qz.length);
  const g = grade(qz, ans);
  assert.equal(g.foreign.right, 3); assert.ok(g.cue6.right >= 2);
  assert.equal(groundedShare(ans, fl), 1);
  const bad = [{ refused: false, id: 0, answer: '“a completely made up quotation here” (x)' }, { refused: true, id: -1, answer: 'That is not in my memory.' }];
  assert.equal(groundedShare(bad, fl), 0.5);
  assert.equal(groundedShare([], fl), null); assert.equal(groundedShare(null, fl), null);
  assert.equal(groundedShare([{ refused: false, id: 999, answer: '“the coral was seen” (x)' }], fl), 0);
  assert.equal(recallRun(fl, [{ q: 'coral reef' }], { dense: false }).length, 1);
});
test('vectorRecall: how much of one store\'s nearest notes the other store also finds (1 for a store against itself)', () => {
  const texts = items.slice(0, 8).map((it) => it.text);
  assert.equal(vectorRecall(fl, fl, texts, 5), 1);
  const v = vectorRecall(fl, pq, texts, 5);
  assert.ok(v > 0 && v <= 1);
  assert.equal(vectorRecall(fl, pq, [], 5), null); assert.equal(vectorRecall(null, pq, texts), null); assert.equal(vectorRecall(fl, null, texts), null);
});
test('familiarityGain and continueGain: reading makes the notes it read easier, the memory itself is left alone', () => {
  const g = familiarityGain(full.mem, [items[0].text, items[9].text]);
  assert.ok(g > 0 && g < 0.5);
  const snap = full.mem.snap, chars = full.mem.chars;
  const c = continueGain(full.mem, [items[3].text], [items[3].text]);
  assert.ok(c.after > c.before); assert.ok(Math.abs(c.before - familiarityGain(full.mem, [items[3].text])) < 1e-12);
  assert.equal(full.mem.snap, snap); assert.equal(full.mem.chars, chars);
  assert.equal(familiarityGain({ ...full.mem, snap: null }, ['x y z']), null); assert.equal(familiarityGain(null, ['x']), null); assert.equal(familiarityGain(full.mem, []), null);
  assert.equal(familiarityGain(full.mem, ['']), null); assert.equal(familiarityGain(full.mem, 'text'), null); assert.equal(familiarityGain(full.mem, [null, items[0].text]), familiarityGain(full.mem, [items[0].text]));
  assert.equal(familiarityGain({ ...full.mem, snap: undefined }, [items[0].text]), null);
});
