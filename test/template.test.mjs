import test from 'node:test';
import assert from 'node:assert/strict';
import { template, widthOf, registry, encode, decode, plainBytes } from '../src/template.mjs';

const T = template('answer', [{ k: 'rung', t: 'enum', v: ['laptop', 'phone', 'node', 'mesh'] }, { k: 'topic', t: 'uint', bits: 5 }, { k: 'refused', t: 'flag' }, { k: 'sure', t: 'enum', v: ['a', 'b', 'c'] }]);
test('template: checked on the way in', () => {
  assert.equal(T.name, 'answer'); assert.equal(T.fields.length, 4);
  assert.equal(template('', [{ k: 'a', t: 'flag' }]), null);
  assert.equal(template(5, [{ k: 'a', t: 'flag' }]), null);
  assert.equal(template('x', []), null); assert.equal(template('x', null), null);
  assert.equal(template('x', [{ k: 'a', t: 'flag' }, { k: 'a', t: 'flag' }]), null);
  assert.equal(template('x', [{ k: '', t: 'flag' }]), null); assert.equal(template('x', [null]), null);
  assert.equal(template('x', [{ k: 'a', t: 'enum', v: ['one'] }]), null);
  assert.equal(template('x', [{ k: 'a', t: 'enum', v: ['one', 'one'] }]), null);
  assert.equal(template('x', [{ k: 'a', t: 'enum' }]), null);
  assert.notEqual(template('x', [{ k: 'a', t: 'enum', v: ['one', 'two'] }]), null);
  assert.equal(template('x', [{ k: 'a', t: 'uint', bits: 0 }]), null); assert.equal(template('x', [{ k: 'a', t: 'uint', bits: 33 }]), null); assert.equal(template('x', [{ k: 'a', t: 'uint', bits: 1.5 }]), null);
  assert.notEqual(template('x', [{ k: 'a', t: 'uint', bits: 32 }]), null); assert.notEqual(template('x', [{ k: 'a', t: 'uint', bits: 1 }]), null);
  assert.equal(template('x', [{ k: 'a', t: 'float' }]), null);
});
test('an enum may hold 65536 words and no more', () => {
  const v = Array.from({ length: 65536 }, (_, i) => 'w' + i);
  assert.notEqual(template('x', [{ k: 'a', t: 'enum', v }]), null);
  assert.equal(template('x', [{ k: 'a', t: 'enum', v: [...v, 'extra'] }]), null);
  assert.equal(widthOf({ t: 'enum', v }), 16);
});
test('widthOf: a flag is one bit, an enum the bits its words need, a uint its bits', () => {
  assert.equal(widthOf({ t: 'flag' }), 1); assert.equal(widthOf({ t: 'uint', bits: 7 }), 7);
  assert.equal(widthOf({ t: 'enum', v: ['a', 'b'] }), 1); assert.equal(widthOf({ t: 'enum', v: ['a', 'b', 'c'] }), 2);
  assert.equal(widthOf({ t: 'enum', v: ['a', 'b', 'c', 'd'] }), 2); assert.equal(widthOf({ t: 'enum', v: ['a', 'b', 'c', 'd', 'e'] }), 3);
});
test('registry: templates held by name, at most 255, no repeats', () => {
  const R = registry([T]);
  assert.equal(R.byName.get('answer'), 0); assert.equal(R.list.length, 1);
  assert.equal(registry([]), null); assert.equal(registry(null), null); assert.equal(registry([T, T]), null); assert.equal(registry([null]), null);
  const many = Array.from({ length: 255 }, (_, i) => template('t' + i, [{ k: 'a', t: 'flag' }]));
  assert.notEqual(registry(many), null);
  assert.equal(registry([...many, template('extra', [{ k: 'a', t: 'flag' }])]), null);
});
test('encode packs the values most significant bit first behind the template number; decode gives the record back', () => {
  const R = registry([T]);
  const b = encode(R, 'answer', { rung: 'node', topic: 19, refused: true, sure: 'c' });
  // rung node = 10, topic 19 = 10011, refused = 1, sure c = 10  → 10 10011 1 10 = 1010 0111 | 10......
  assert.deepEqual(Array.from(b), [0, 0b10100111, 0b10000000]);
  assert.deepEqual(decode(R, b), { name: 'answer', rec: { rung: 'node', topic: 19, refused: true, sure: 'c' } });
  for (const rec of [{ rung: 'laptop', topic: 0, refused: false, sure: 'a' }, { rung: 'mesh', topic: 31, refused: true, sure: 'b' }]) assert.deepEqual(decode(R, encode(R, 'answer', rec)).rec, rec);
  const R2 = registry([template('other', [{ k: 'a', t: 'flag' }]), T]);
  assert.equal(encode(R2, 'answer', { rung: 'laptop', topic: 0, refused: false, sure: 'a' })[0], 1);
  assert.equal(decode(R2, encode(R2, 'answer', { rung: 'laptop', topic: 3, refused: false, sure: 'a' })).name, 'answer');
});
test('encode refuses a value the template cannot hold, never truncates; decode refuses bytes that are not a record', () => {
  const R = registry([T]), ok = { rung: 'node', topic: 3, refused: false, sure: 'a' };
  assert.equal(encode(R, 'nope', ok), null); assert.equal(encode(null, 'answer', ok), null); assert.equal(encode(R, 'answer', null), null); assert.equal(encode(R, 'answer', 5), null);
  assert.equal(encode(R, 'answer', { ...ok, rung: 'tablet' }), null);
  assert.equal(encode(R, 'answer', { ...ok, topic: 32 }), null); assert.notEqual(encode(R, 'answer', { ...ok, topic: 31 }), null);
  assert.equal(encode(R, 'answer', { ...ok, topic: -1 }), null); assert.equal(encode(R, 'answer', { ...ok, topic: 1.5 }), null);
  assert.equal(encode(R, 'answer', { ...ok, refused: 1 }), null);
  const b = encode(R, 'answer', ok);
  assert.equal(decode(R, b.subarray(0, 2)), null); assert.equal(decode(R, Uint8Array.of(0, 0, 0, 0)), null);
  assert.equal(decode(R, Uint8Array.of(7, 0, 0)), null); assert.equal(decode(R, Uint8Array.of(1, 0, 0)), null); assert.equal(decode(R, new Uint8Array(0)), null); assert.equal(decode(null, b), null); assert.equal(decode(R, [0, 1, 2]), null);
  const E = registry([template('e', [{ k: 'a', t: 'enum', v: ['x', 'y', 'z'] }])]);
  assert.equal(decode(E, Uint8Array.of(0, 0b11000000)), null);
  assert.deepEqual(decode(E, Uint8Array.of(0, 0b10000000)).rec, { a: 'z' });
});
test('a uint of 32 bits holds the largest number; plainBytes is the record as indented JSON', () => {
  const R = registry([template('big', [{ k: 'n', t: 'uint', bits: 32 }])]);
  assert.deepEqual(decode(R, encode(R, 'big', { n: 4294967295 })).rec, { n: 4294967295 });
  assert.deepEqual(decode(R, encode(R, 'big', { n: 2147483648 })).rec, { n: 2147483648 });
  assert.equal(encode(R, 'big', { n: 4294967296 }), null);
  assert.equal(plainBytes({ a: 1 }), 12); assert.equal(plainBytes({}), 2);
});
