import { test } from 'node:test';
import assert from 'node:assert/strict';
import K, { CLAIMS, verdicts, receipts, value, holds } from '../src/claims.mjs';

// a run in which every claim passes with room to spare; every number is dyadic so a bar can be hit exactly
const rung = (n, f) => ({ bytesModel: n, bytesAll: n * 2, file: f, reloadExact: 1, runnerSame: 1 });
const r2 = (c, d, a, rt) => ({ recall: { cues: c, refuses: d, grounded: 1, denseOnly: { cues: c } }, route: { acc: rt }, adapt: { gain: a, continue: { before: 0.25, after: 0.5 } } });
const row = (N) => ({ N, agree: 1, lossless: 1, refuse: 1, tongueBytesPerMsg: 2, wordsBytesPerMsg: 32 });
const FIX = () => ({
  rungs: { laptop: rung(2_000_000, null), phone: rung(500_000, 500_000), node: rung(200_000, 200_000) },
  layers: { laptop: { vectors: 12_000, messages: 80, answers: 160 }, phone: { messages: 8, answers: 8 }, node: { vectors: 24 } },
  k2: { rungs: { laptop: r2(1, 1, 0.5, 0.75), phone: r2(1, 1, 0.5, 0.75), node: r2(1, 1, 0.5, 0.75) }, planner: { same: 1 } },
  k3: { rows: [row(4), row(8), row(16), row(32), row(64)] },
  k4: { viewport: 375, phoneFile: 400_000, nodeFile: 200_000, touch: 1, overflow: 0, tapMin: 48, flowOk: 1, sameAnswer: 1, netCalls: 0, actions: 14 },
});
const get = (o, p) => p.split('.').reduce((x, k) => x[k], o);
const set = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((x, k) => x[k], o)[last] = v; return o; };
const EPS = 2 ** -10;
// checks that share a field with another check of the same claim cannot both sit on their bar in one run: the other one is moved out of the way first
const PATCH = {
  'K1:0': (r) => set(r, 'rungs.node.bytesModel', 1), 'K1:1': (r) => set(r, 'rungs.phone.bytesModel', 1), 'K2:0': (r) => set(r, 'k2.rungs.node.recall.cues', 1), 'K2:1': (r) => set(r, 'k2.rungs.phone.recall.cues', 2),
  'K2:3': (r) => set(r, 'k2.rungs.laptop.recall.refuses', 0.9375), 'K2:8': (r) => set(r, 'k2.rungs.node.adapt.gain', 1), 'K2:9': (r) => set(r, 'k2.rungs.phone.adapt.gain', 1), 'K2:11': (r) => set(r, 'k2.rungs.node.route.acc', 1),
  'K2:12': (r) => set(r, 'k2.rungs.phone.route.acc', 1), 'K2:15': (r) => set(r, 'k2.rungs.phone.recall.denseOnly.cues', 2), 'K3:6': (r) => set(r, 'k3.rows.4.tongueBytesPerMsg', 2), 'K3:4': (r) => set(r, 'k3.rows.3.wordsBytesPerMsg', 32),
};

test('the fixture passes every claim, and every claim has an id, a name, a bar in words and checks', () => {
  const vs = verdicts(FIX());
  assert.deepEqual(vs.map((v) => v.id), ['K1', 'K2', 'K3', 'K4']);
  for (const v of vs) assert.equal(v.pass, true, `${v.id}: ${v.result}`);
  for (const c of CLAIMS) { assert.ok(c.name.length > 8 && c.bar.length > 40 && c.checks.length >= 2); assert.ok(['rungs', 'k2', 'k3', 'k4'].includes(c.run)); }
  assert.equal(new Set(CLAIMS.map((c) => c.id)).size, CLAIMS.length);
});
test('with no run every claim is pending: never passed, never failed, by default', () => {
  for (const bad of [null, undefined, 7, 'x', {}, [], { k2: null }]) { assert.deepEqual(verdicts(bad).map((v) => v.pass), CLAIMS.map(() => null), JSON.stringify(bad)); for (const v of verdicts(bad)) assert.equal(v.result, 'the run has not been made'); }
  assert.deepEqual(receipts(null), []); assert.deepEqual(receipts(7), []); assert.deepEqual(receipts({}), []);
  const half = FIX(); delete half.k4; delete half.k3;
  assert.deepEqual(verdicts(half).map((v) => [v.id, v.pass]), [['K1', true], ['K2', true], ['K3', null], ['K4', null]]);
  assert.equal(receipts(half).length, 2);
});
// every check of every claim: exactly at its bar passes, one step beyond fails, and only that claim moves
for (const c of CLAIMS) {
  c.checks.forEach((k, i) => {
    test(`${c.id} check ${i + 1}: ${k.a}${k.b ? ' vs ' + k.b : ''} ${k.op} ${k.bar}`, () => {
      const put = (t) => { const r = FIX(); if (PATCH[`${c.id}:${i}`]) PATCH[`${c.id}:${i}`](r); const base = k.b ? get(r, k.b) : 0; set(r, k.a, k.f === 'abs' ? t : k.f === 'diff' ? base + t : base * t); return r; };
      const verdictOf = (r) => verdicts(r).find((v) => v.id === c.id).pass;
      assert.equal(verdictOf(put(k.bar)), true, 'at the bar');
      const eps = Math.max(EPS, Math.abs(k.bar) * 2 ** -10);
      if (k.op === '>=') { assert.equal(verdictOf(put(k.bar - eps)), false, 'just under'); assert.equal(verdictOf(put(k.bar + eps)), true); }
      if (k.op === '<=') { assert.equal(verdictOf(put(k.bar + eps)), false, 'just over'); assert.equal(verdictOf(put(k.bar - eps)), true); }
      if (k.op === '===') { assert.equal(verdictOf(put(k.bar + eps)), false); assert.equal(verdictOf(put(k.bar - eps)), false); }
      const fail = verdicts(put(k.bar + (k.op === '<=' ? eps : -eps)));
      for (const v of fail) if (v.id !== c.id && !(CLAIMS.find((x) => x.id === v.id).run === c.run)) assert.equal(v.pass, true, `${v.id} should not move`);
    });
  });
}
test('a missing or non-numeric field fails its claim (it is not pending, the run is there)', () => {
  const r = FIX(); delete r.k3.rows[3].agree;
  assert.equal(verdicts(r).find((v) => v.id === 'K3').pass, false);
  assert.match(verdicts(r).find((v) => v.id === 'K3').result, /missing/);
  const s = FIX(); s.k3.rows[1].lossless = 'yes'; assert.equal(verdicts(s).find((v) => v.id === 'K3').pass, false);
  const t = FIX(); t.k4.flowOk = undefined; assert.equal(verdicts(t).find((v) => v.id === 'K4').pass, false);
  const z = FIX(); z.rungs.phone.bytesModel = 0; assert.equal(verdicts(z).find((v) => v.id === 'K1').pass, false);
});
test('value and holds', () => {
  const run = { a: 6, b: 3, t: true, f: false, s: 'x' };
  assert.equal(value(run, { a: 'a', f: 'abs' }), 6); assert.equal(value(run, { a: 'a', b: 'b', f: 'diff' }), 3); assert.equal(value(run, { a: 'a', b: 'b', f: 'ratio' }), 2);
  assert.equal(value(run, { a: 't', f: 'abs' }), 1); assert.equal(value(run, { a: 'f', f: 'abs' }), 0);
  assert.ok(Number.isNaN(value(run, { a: 'a', b: 'zz', f: 'diff' }))); assert.ok(Number.isNaN(value(run, { a: 'zz', b: 'b', f: 'ratio' }))); assert.ok(Number.isNaN(value(run, { a: 'a', b: 'b', f: 'what' })));
  assert.ok(Number.isNaN(value({ a: '6', b: 3 }, { a: 'a', b: 'b', f: 'diff' }))); assert.ok(Number.isNaN(value({ a: 6, b: '3' }, { a: 'a', b: 'b', f: 'ratio' })));
  assert.equal(value(null, { a: 'a', f: 'abs' }), undefined);
  assert.equal(value({ a: { b: { c: 4 } } }, { a: 'a.b.c', f: 'abs' }), 4); assert.equal(value({ a: null }, { a: 'a.b', f: 'abs' }), undefined);
  assert.equal(holds(5, '>=', 5), true); assert.equal(holds(4.99, '>=', 5), false); assert.equal(holds(5, '<=', 5), true); assert.equal(holds(5.01, '<=', 5), false);
  assert.equal(holds(1, '===', 1), true); assert.equal(holds(2, '===', 1), false); assert.equal(holds(1, '??', 1), false);
  assert.equal(holds(NaN, '>=', 0), false); assert.equal(holds('5', '>=', 0), false); assert.equal(holds(undefined, '<=', 9), false); assert.equal(holds(Infinity, '>=', 0), false);
});
test('receipts are the page numbers, each from the run', () => {
  const rc = receipts(FIX());
  assert.deepEqual(rc.map((r) => [r.was, r.now]), [['1.91 MB', '195 KB'], ['100%', '100%'], ['32.00 B', '2.00 B'], ['14', '0']]);
  assert.match(rc[0].label, /10\.00× smaller/); assert.match(rc[2].label, /32 nodes.*100%/); assert.match(rc[3].label, /375-pixel/);
  const noRows = FIX(); noRows.k3.rows = []; assert.equal(receipts(noRows).length, 3);
  const big = FIX(); big.rungs.node.bytesModel = 3 * 1048576; big.rungs.laptop.bytesModel = 6 * 1048576; assert.equal(receipts(big)[0].was, '6.00 MB'); assert.equal(receipts(big)[0].now, '3.00 MB');
  const edge = FIX(); edge.rungs.node.bytesModel = 1048576; assert.equal(receipts(edge)[0].now, '1.00 MB'); edge.rungs.node.bytesModel = 1048575; assert.equal(receipts(edge)[0].now, '1024 KB');
  assert.equal(K.verdicts, verdicts);
});
