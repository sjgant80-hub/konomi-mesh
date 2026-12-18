import test from 'node:test';
import assert from 'node:assert/strict';
import { rng, documentFrequency, distinctive, foreignWords, makeQuiz, grade } from '../src/quiz.mjs';

const NOTES = Array.from({ length: 12 }, (_, i) => ({ id: i, topic: i % 3, text: `Alpha${'abcdefghijkl'[i]}word beta${'abcdefghijkl'[i]}thing gamma${'abcdefghijkl'[i]}place common words appear everywhere along with shared stuff delta${'abcdefghijkl'[i]}thing and epsilon${'abcdefghijkl'[i]}idea zeta${'abcdefghijkl'[i]}kind.` }));
const OTHER = 'quartz granite basalt feldspar mica obsidian pumice shale slate marble';
test('rng is a seeded stream in [0, 1), the same on every machine', () => {
  const a = rng(5), b = rng(5), c = rng(6);
  const xs = [a(), a(), a()], ys = [b(), b(), b()];
  assert.deepEqual(xs, ys); assert.notEqual(c(), xs[0]);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.equal(rng(1)(), ((Math.imul(1, 1664525) + 1013904223) >>> 0) / 4294967296);
  assert.equal(rng('x')(), rng(0)());
});
test('documentFrequency counts the notes that hold a word; distinctive picks the rarest long words, the alphabet breaking ties', () => {
  const df = documentFrequency(NOTES);
  assert.equal(df.get('common'), 12); assert.equal(df.get('alphaaword'), 1);
  assert.equal(documentFrequency(null).size, 0);
  const d = distinctive(NOTES[0].text, df, 3);
  assert.deepEqual(d, ['alphaaword', 'betaathing', 'deltaathing']);
  assert.deepEqual(distinctive('cat dog common words', df, 5), ['common', 'word']);
  assert.deepEqual(distinctive('zzzz aaaa', new Map(), 2), ['aaaa', 'zzzz']);
});
test('foreignWords: words of the other text that no note holds, four letters or more, once each, in order', () => {
  assert.deepEqual(foreignWords(NOTES, OTHER + ' quartz common the'), ['quartz', 'granite', 'basalt', 'feldspar', 'mica', 'obsidian', 'pumice', 'shale', 'slate', 'marble']);
  assert.deepEqual(foreignWords(NOTES, 'common words'), []);
  assert.deepEqual(foreignWords(NOTES, 'cat'), []);
});
test('makeQuiz: cue6 and cue3 from a note, foreign and mixed that no note can answer; the same seed the same quiz', () => {
  const qz = makeQuiz(NOTES, { seed: 3, perKind: 4, other: OTHER });
  const by = (k) => qz.filter((x) => x.kind === k);
  assert.equal(by('cue6').length, 4); assert.equal(by('cue3').length, 4); assert.equal(by('cue2').length, 4); assert.equal(by('foreign').length, 4); assert.equal(by('mixed').length, 4);
  for (const x of by('cue6')) { const n = NOTES[x.id]; assert.equal(x.topic, n.topic); const w = x.q.split(' '); assert.equal(w.length, 6); for (const t of w) assert.ok(n.text.toLowerCase().includes(t)); }
  for (const x of by('cue3')) { const w = x.q.split(' '); assert.equal(w.length, 3); for (const t of w) assert.ok(NOTES[x.id].text.toLowerCase().includes(t)); }
  for (const x of by('cue2')) { const w = x.q.split(' '); assert.equal(w.length, 2); for (const t of w) assert.ok(NOTES[x.id].text.toLowerCase().includes(t)); }
  for (const x of by('foreign')) { assert.equal(x.id, -1); assert.equal(x.topic, -1); const w = x.q.split(' '); assert.equal(w.length, 5); for (const t of w) assert.ok(OTHER.includes(t)); }
  for (const x of by('mixed')) { assert.equal(x.id, -1); const w = x.q.split(' '); assert.equal(w.length, 5); assert.ok(NOTES.some((n) => n.text.toLowerCase().includes(w[0]))); for (const t of w.slice(1)) assert.ok(OTHER.includes(t)); }
  assert.deepEqual(makeQuiz(NOTES, { seed: 3, perKind: 4, other: OTHER }), qz);
  assert.notDeepEqual(makeQuiz(NOTES, { seed: 4, perKind: 4, other: OTHER }), qz);
  assert.equal(new Set(by('cue6').map((x) => x.id)).size, 4);
  assert.equal(makeQuiz(NOTES, { seed: 3, perKind: 40, other: OTHER }).filter((x) => x.kind === 'cue6').length, 12);
});
test('makeQuiz: no other text means no refusal questions; short or missing notes make nothing', () => {
  assert.deepEqual(makeQuiz(NOTES, { seed: 1, perKind: 2 }).map((x) => x.kind), ['cue6', 'cue3', 'cue2', 'cue6', 'cue3', 'cue2']);
  assert.deepEqual(makeQuiz(NOTES, { seed: 1, perKind: 2, other: 'quartz granite basalt' }).map((x) => x.kind), ['cue6', 'cue3', 'cue2', 'cue6', 'cue3', 'cue2']);
  assert.deepEqual(makeQuiz([{ id: 0, topic: 0, text: 'too short' }], { other: OTHER }), []);
  assert.deepEqual(makeQuiz(null), []); assert.deepEqual(makeQuiz([null, { id: 1 }]), []);
  assert.equal(makeQuiz(NOTES, { seed: 1, perKind: 2, other: OTHER }).length, 10);
  assert.equal(makeQuiz(NOTES, { perKind: 2, other: OTHER }).length, 10);
});
test('grade: right means the note it came from for a cue and a refusal for the rest', () => {
  const quiz = [{ kind: 'cue6', id: 3 }, { kind: 'cue6', id: 4 }, { kind: 'cue6', id: 5 }, { kind: 'foreign', id: -1 }, { kind: 'foreign', id: -1 }, { kind: 'mixed', id: -1 }];
  const answers = [{ refused: false, id: 3 }, { refused: false, id: 9 }, { refused: false, id: 8 }, { refused: true, id: -1 }, { refused: false, id: 2 }, null];
  assert.deepEqual(grade(quiz, answers), { cue6: { asked: 3, right: 1, refused: 0 }, foreign: { asked: 2, right: 1, refused: 1 }, mixed: { asked: 1, right: 0, refused: 0 } });
  assert.deepEqual(grade([{ kind: 'cue3', id: 0 }], [{ refused: true, id: 0 }]), { cue3: { asked: 1, right: 0, refused: 1 } });
  assert.deepEqual(grade([], []), {});
});
test('makeQuiz is pinned for a seed: the same questions on every machine', () => {
  const qz = makeQuiz(NOTES, { seed: 3, perKind: 2, other: OTHER });
  assert.deepEqual(qz.map((x) => [x.kind, x.q, x.id]), [["cue6", "alphaeword betaething deltaething epsiloneidea gammaeplace zetaekind", 4], ["cue3", "betaething deltaething alphaeword", 4], ["cue2", "along alphaeword", 4], ["cue6", "alphafword betafthing deltafthing epsilonfidea gammafplace zetafkind", 5], ["cue3", "betafthing deltafthing alphafword", 5], ["cue2", "epsilonfidea appear", 5], ["foreign", "obsidian shale slate marble mica", -1], ["foreign", "mica pumice basalt marble feldspar", -1], ["mixed", "alphacword pumice basalt obsidian granite", -1], ["mixed", "alphafword marble quartz feldspar mica", -1]]);
});
test('the thresholds: a note needs eight words to be asked about, six rare words for a cue6, three for a cue3, two for a cue2; five foreign words for a refusal', () => {
  const mk = (id, words) => ({ id, topic: id % 2, text: words.join(' ') });
  const six = mk(0, ['alphax', 'betay', 'gammaz', 'deltaw', 'omegav', 'sigmau', 'cat', 'dog']), five = mk(1, ['alphap', 'betaq', 'gammar', 'deltas', 'omegat', 'cat', 'dog', 'fox']);
  const three = mk(2, ['alphaa', 'betab', 'gammac', 'cat', 'dog', 'fox', 'ant', 'bee']), two = mk(3, ['alphad', 'betae', 'cat', 'dog', 'fox', 'ant', 'bee', 'owl']);
  const seven = mk(4, ['alphaf', 'betag', 'gammah', 'deltai', 'omegaj', 'sigmak', 'cat']), one = mk(5, ['alphal', 'cat', 'dog', 'fox', 'ant', 'bee', 'owl', 'pig']);
  const qz = makeQuiz([six, five, three, two, seven, one], { seed: 1, perKind: 10 });
  const kinds = (id) => qz.filter((x) => x.id === id).map((x) => x.kind).sort();
  assert.deepEqual(kinds(0), ['cue2', 'cue3', 'cue6']); assert.deepEqual(kinds(1), ['cue2', 'cue3']); assert.deepEqual(kinds(2), ['cue2', 'cue3']);
  assert.deepEqual(kinds(3), ['cue2']); assert.deepEqual(kinds(4), []); assert.deepEqual(kinds(5), []);
  const five4 = 'quartz granite basalt feldspar mica';
  assert.deepEqual(makeQuiz([six], { seed: 1, perKind: 1, other: five4 }).map((x) => x.kind), ['cue6', 'cue3', 'cue2', 'foreign', 'mixed']);
  assert.deepEqual(makeQuiz([six], { seed: 1, perKind: 1, other: 'quartz granite basalt feldspar' }).map((x) => x.kind), ['cue6', 'cue3', 'cue2']);
});
import { shared } from '../src/quiz.mjs';
const note = (i, words) => ({ id: i, topic: i % 2, text: [...words, 'filler', 'padding', 'sentence', 'support', 'cat', 'extras', 'another', 'wording'].join(' ') });
const GIST = [note(0, ['uniqzero', 'harbor', 'lantern', 'fiver']), note(1, ['uniqone', 'harbor', 'lantern', 'fiver']), note(2, ['uniqtwo', 'harbor', 'fiver']), note(3, ['uniqthree', 'harbor', 'fiver']), note(4, ['uniqfour', 'fiver']),
  note(5, ['uniqfive', 'lonely']), note(6, ['uniqsix', 'lonely']), note(7, ['uniqseven', 'nothing'])];
test('shared: the words of a note that between two notes and the limit hold, four letters or more', () => {
  const df = documentFrequency(GIST);
  assert.equal(df.get('harbor'), 4); assert.equal(df.get('lantern'), 2); assert.equal(df.get('fiver'), 5);
  assert.deepEqual(shared(GIST[0].text, df, 4), ['harbor', 'lantern']);
  assert.deepEqual(shared(GIST[0].text, df, 5), ['harbor', 'lantern', 'fiver']);
  assert.deepEqual(shared(GIST[0].text, df, 3), ['lantern']);
  assert.deepEqual(shared('cat dog harbor', df, 4), ['harbor']);
});
test('gist: two words that a few notes hold, asked of a note that has two such words', () => {
  const g = makeQuiz(GIST, { seed: 1, perKind: 8 }).filter((x) => x.kind === 'gist');
  assert.deepEqual(g.map((x) => x.id).sort(), [0, 1]);
  for (const x of g) { const w = x.q.split(' '); assert.equal(w.length, 2); for (const t of w) assert.ok(GIST[x.id].text.includes(t)); }
  assert.deepEqual(g.filter((x) => x.id <= 1).map((x) => x.q.split(' ').sort().join(' ')), ['harbor lantern', 'harbor lantern']);
});
test('the limit on a shared word grows with the notes: a twentieth of them, at least four', () => {
  const big = Array.from({ length: 100 }, (_, i) => note(i, ['uniq' + 'abcdefghij'[i % 10] + 'klmnopqrst'[Math.floor(i / 10)] + 'x', i < 5 ? 'quincefive' : '', i < 5 ? 'quincetwo' : '', i < 6 ? 'quincesix' : ''].filter(Boolean)));
  const g = makeQuiz(big, { seed: 1, perKind: 100 }).filter((x) => x.kind === 'gist');
  assert.ok(g.some((x) => x.q.includes('quincefive'))); assert.ok(!g.some((x) => x.q.includes('quincesix')));
});
test('shared: a word of exactly four letters counts, one of three does not; the limits are inclusive', () => {
  const df = new Map([['ship', 2], ['harbor', 4], ['cat', 2], ['once', 1], ['many', 5]]);
  assert.deepEqual(shared('ship harbor cat once many', df, 4), ['ship', 'harbor']);
  assert.deepEqual(shared('ship harbor many', df, 5), ['ship', 'harbor', 'many']);
});
