import test from 'node:test';
import assert from 'node:assert/strict';
import { terms, buildIndex, search, coverage, rank, sentences, quoteOf, quotesIn, REFUSAL, isRefusal, quotesGrounded } from '../src/ground.mjs';

test('terms: lower case, plural s dropped, stop words and short fragments left out, numbers kept', () => {
  assert.deepEqual(terms('The Shells of the Coral Reefs, and 1842!'), ['shell', 'coral', 'reef', '1842']);
  assert.deepEqual(terms('glass boss class'), ['glass', 'boss', 'class']);
  assert.deepEqual(terms('is it to be an ox'), []);
  assert.deepEqual(terms('abc ab 12 1'), ['abc', '12', '1']);
  assert.deepEqual(terms('bus gas'), ['bus', 'gas']);
  assert.deepEqual(terms(null), []);
  assert.deepEqual(terms({ toString() { throw new Error('x'); } }), []);
});
test('buildIndex and search: BM25 ranks the note that holds the rarer word, ties by the lower index', () => {
  const idx = buildIndex([{ text: 'coral coral reef' }, { text: 'reef shell shell' }, { text: 'nothing here' }]);
  assert.equal(idx.n, 3);
  assert.equal(idx.len[0], 3);
  assert.ok(Math.abs(idx.avg - 8 / 3) < 1e-12);
  assert.deepEqual(search(idx, 'coral').map((h) => h.i), [0]);
  assert.deepEqual(search(idx, 'reef').map((h) => h.i), [0, 1]);
  assert.deepEqual(search(idx, 'coral reef shell').map((h) => h.i), [0, 1]);
  assert.deepEqual(search(idx, 'zebra'), []);
  assert.deepEqual(search(idx, 'reef', 1).length, 1);
  assert.deepEqual(search(null, 'reef'), []);
  assert.deepEqual(search({ post: 5 }, 'reef'), []);
  const one = buildIndex([{ text: 'alpha beta' }, { text: 'alpha beta' }]);
  assert.deepEqual(search(one, 'alpha').map((h) => h.i), [0, 1]);
  const tie = buildIndex([{ text: 'bbbb' }, { text: 'aaaa' }]);
  assert.deepEqual(search(tie, 'aaaa bbbb').map((h) => h.i), [0, 1]);
  const s = search(idx, 'coral')[0].score, expected = Math.log(1 + (3 - 1 + 0.5) / (1 + 0.5)) * 2 / (2 + 1.2 * (1 - 0.75 + 0.75 * 3 / (8 / 3)));
  assert.ok(Math.abs(s - expected) < 1e-12);
  assert.equal(buildIndex(null).n, 0);
});
test('coverage: the share of the question\'s distinct words the text holds', () => {
  assert.equal(coverage('coral reef shell', 'a coral reef'), 2 / 3);
  assert.equal(coverage('coral coral', 'coral'), 1);
  assert.equal(coverage('', 'coral'), 0);
  assert.equal(coverage('the of', 'coral'), 0);
  assert.equal(coverage('zebra', 'coral'), 0);
});
test('rank: duplicates dropped, best coverage first, the retriever\'s order breaks a tie, a floor and a cap', () => {
  const c = [{ id: 1, text: 'coral' }, { id: 2, text: 'coral reef' }, { id: 3, text: 'coral reef' }, { id: 4, text: 'reef shell coral' }, { id: 5, text: 'zebra' }, { id: 6, text: '   ' }, { id: 7 }, { id: 8, text: 'Coral   Reef ' }];
  const r = rank('coral reef', c, { n: 5, minCoverage: 0.5 });
  assert.deepEqual(r.map((x) => x.id), [2, 4, 8, 1]);
  assert.deepEqual(r.map((x) => x.coverage), [1, 1, 1, 0.5]);
  assert.deepEqual(r.map((x) => x.pos), [1, 3, 7, 0]);
  assert.deepEqual(rank('coral reef', c, { n: 1 }).map((x) => x.id), [2]);
  assert.deepEqual(rank('coral reef', c, { n: 0 }), []);
  assert.deepEqual(rank('coral reef', c, { n: 5, minCoverage: 1 }).map((x) => x.id), [2, 4, 8]);
  assert.deepEqual(rank('coral reef', c).map((x) => x.id), [2, 4, 8, 1]);
  assert.deepEqual(rank('coral', null), []);
  assert.deepEqual(rank('coral', [{ id: 1, text: 'coral' }], { n: 'x' }), []);
  assert.deepEqual(rank('coral', [{ id: 1, text: 'coral' }], { n: '3' }).map((x) => x.id), [1]);
});
test('sentences and quoteOf: the sentence that covers the question best, word for word', () => {
  assert.deepEqual(sentences('One reef.  Two shells! Three?  Four; five: six'), ['One reef.', 'Two shells!', 'Three?', 'Four;', 'five:', 'six']);
  assert.deepEqual(sentences('   '), []);
  assert.deepEqual(sentences(null), []);
  const t = 'The wind blew. A coral reef grew near the shells. The coral died.';
  assert.equal(quoteOf(t, 'coral reef shells'), 'A coral reef grew near the shells.');
  assert.equal(quoteOf(t, 'coral'), 'A coral reef grew near the shells.');
  assert.equal(quoteOf(t, 'wind'), 'The wind blew.');
  assert.equal(quoteOf('', 'coral'), '');
  assert.equal(quoteOf('Only one sentence here', 'zebra'), 'Only one sentence here');
});
test('quotesIn, isRefusal and quotesGrounded: a quotation must be inside a note word for word', () => {
  assert.deepEqual(quotesIn('He said "the coral reef grew" and “it was slow” and "no".'), ['the coral reef grew', 'it was slow']);
  assert.deepEqual(quotesIn(null), []);
  assert.equal(isRefusal(REFUSAL), true);
  assert.equal(isRefusal('that is NOT in my memory, sorry'), true);
  assert.equal(isRefusal('I know it'), false);
  assert.equal(isRefusal(' x. That is not in my memory.'), false);
  const notes = [{ text: 'A coral reef grew near the shells.' }, { text: 'Other things' }];
  assert.deepEqual(quotesGrounded('“A coral reef grew near the shells.” (x)', notes), { ok: true, ungrounded: [] });
  assert.deepEqual(quotesGrounded('“A coral reef grew near the moon.” (x)', notes), { ok: false, ungrounded: ['A coral reef grew near the moon.'] });
  assert.deepEqual(quotesGrounded('no quote at all', notes), { ok: true, ungrounded: [] });
  assert.deepEqual(quotesGrounded('“near the shells. Other things”', notes), { ok: false, ungrounded: ['near the shells. Other things'] });
  assert.deepEqual(quotesGrounded('“grew near the”', null), { ok: false, ungrounded: ['grew near the'] });
});
