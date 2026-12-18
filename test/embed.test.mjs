import test from 'node:test';
import assert from 'node:assert/strict';
import { DIM, hash32, features, embed, cosine } from '../src/embed.mjs';

test('hash32 is FNV-1a, seedable, uint32', () => {
  assert.equal(hash32(''), 0x811c9dc5);
  assert.equal(hash32('a'), 0xe40c292c);
  assert.equal(hash32('foobar'), 0xbf9cf968);
  assert.notEqual(hash32('a', 1), hash32('a'));
  assert.equal(hash32('', 7), 7);
});
test('features: each word weight 1, each neighbouring pair 0.5, each letter triple of a word of five letters or more 0.25', () => {
  assert.deepEqual(features('coral reef'), [['coral', 1], ['coral reef', 0.5], ['#cor', 0.25], ['#ora', 0.25], ['#ral', 0.25], ['reef', 1]]);
  assert.deepEqual(features('reef'), [['reef', 1]]);
  assert.deepEqual(features('the of'), []);
  assert.deepEqual(features(null), []);
});
test('embed: 768 numbers of unit length, the same text the same vector, null when no word is usable', () => {
  const v = embed('The coral reef grew near the shells.');
  assert.equal(v.length, DIM);
  assert.ok(v instanceof Float32Array);
  assert.ok(Math.abs(cosine(v, v) - 1) < 1e-6);
  let n = 0; for (const x of v) n += x * x;
  assert.ok(Math.abs(n - 1) < 1e-5);
  assert.deepEqual(Array.from(embed('The coral reef grew near the shells.')), Array.from(v));
  assert.equal(embed('the of and'), null);
  assert.equal(embed(''), null);
  assert.equal(embed(undefined), null);
  assert.equal(DIM, 768);
});
test('embed: texts that share words point the same way, unrelated texts do not', () => {
  const a = embed('coral reef grew near shells'), b = embed('the coral reef near shells grew slowly'), c = embed('parliament voted taxes budget'), d = embed('parliament voted taxes');
  assert.ok(cosine(a, b) > 0.6);
  assert.ok(Math.abs(cosine(a, c)) < 0.2);
  assert.ok(cosine(c, d) > 0.6);
  assert.ok(cosine(a, b) > cosine(a, c));
});
test('embed: a repeated word counts on a log scale', () => {
  const once = embed('coral reef'), many = embed('coral coral coral coral coral coral reef');
  assert.ok(cosine(once, many) < 0.999);
  assert.ok(cosine(once, many) > 0.8);
  const only = embed('coral'), twice = embed('coral coral');
  assert.ok(cosine(only, twice) > 0.9 && cosine(only, twice) < 0.9999);
});
test('the hash spreads over places and signs (not one place, not one sign)', () => {
  const v = embed('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda');
  let pos = 0, neg = 0, nz = 0;
  for (const x of v) { if (x > 0) pos++; if (x < 0) neg++; if (x !== 0) nz++; }
  assert.ok(pos > 20 && neg > 10 && nz > 35);
});
test('cosine: the dot of unit vectors, 0 for a bad pair', () => {
  assert.equal(cosine(Float32Array.of(1, 0), Float32Array.of(0, 1)), 0);
  assert.equal(cosine(Float32Array.of(3, 4), Float32Array.of(3, 4)), 1);
  assert.equal(cosine(Float32Array.of(1, 0), Float32Array.of(1, 0, 0)), 0);
  assert.equal(cosine(Float32Array.of(0, 0), Float32Array.of(1, 0)), 0);
  assert.equal(cosine(Float32Array.of(1, 0), Float32Array.of(0, 0)), 0);
  assert.equal(cosine(null, Float32Array.of(1)), 0);
  assert.equal(cosine(Float32Array.of(1), null), 0);
  assert.equal(cosine(Float32Array.of(1, 2), Float32Array.of(-1, -2)), -1);
});
