// quiz.mjs — questions made from the user's own notes, with no model, so the mind can be tested on what it actually holds.
// Four kinds the mind can answer, two it must refuse:
//   cue6      six of a note's most distinctive words, the way a person types a half-remembered thing        → the note it came from
//   cue3      three of its eight most distinctive words, picked by the seed                                  → the same note
//   cue2      two of them: a thin cue that another note may also half-match, the hardest the mind is asked to answer      → the same note
//   gist      two words of the note that a few other notes also hold: the half-remembered gist of a thing, where several notes compete and the one it
//             came from has to win                                                                                            → the same note
//   foreign   five words that appear in none of the notes                                                   → "that is not in my memory"
//   mixed     one distinctive word of a note and four words that appear in none of the notes                → "that is not in my memory"
// A word is distinctive when few notes hold it (the rarer, the more). Everything is seeded: the same notes and seed give the same questions.
// Pure and total: a bad input yields [], never an exception.
import { terms } from './ground.mjs';

/** rng(seed) → a stream in [0, 1) */
export function rng(seed) {
  let s = (Number.isInteger(seed) ? seed : 0) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** documentFrequency(items) → Map word → how many notes hold it */
export function documentFrequency(items) {
  const df = new Map();
  for (const it of Array.isArray(items) ? items : []) for (const w of new Set(terms(it && it.text))) df.set(w, (df.get(w) || 0) + 1);
  return df;
}

/** distinctive(text, df, n) → the n rarest words of the text (the alphabet breaks a tie), rarest first */
export function distinctive(text, df, n) {
  return [...new Set(terms(text))].filter((w) => w.length >= 4).sort((a, b) => (df.get(a) || 1) - (df.get(b) || 1) || a.localeCompare(b, 'en')).slice(0, n);
}

/** shared(text, df, n, hi) → the words of the text that between 2 and hi notes hold (four letters or more, distinct, in the order they appear) */
export function shared(text, df, hi) {
  return [...new Set(terms(text))].filter((w) => w.length >= 4 && df.get(w) >= 2 && df.get(w) <= hi);
}

/** foreignWords(items, otherText) → words of otherText that none of the notes hold (four letters or more, distinct, in the order they first appear) */
export function foreignWords(items, otherText) {
  const df = documentFrequency(items);
  return [...new Set(terms(otherText))].filter((w) => w.length >= 4 && !df.has(w));
}

const pick = (xs, n, r) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

/** makeQuiz(items, { seed, perKind, other }) → [{ kind, q, id, topic }] — id is the note the question came from (-1 for a question the mind must refuse);
 *  other is any text with words the notes do not hold (it makes the foreign words) */
export function makeQuiz(items, { seed = 1, perKind = 30, other = '' } = {}) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && typeof it.text === 'string' && terms(it.text).length >= 8);
  if (!list.length) return [];
  const df = documentFrequency(items), r = rng(seed), foreign = foreignWords(items, other), hi = Math.max(4, Math.ceil(list.length / 20)), out = [];
  const notes = pick(list, Math.min(perKind, list.length), r);
  for (const it of notes) {
    const d = distinctive(it.text, df, 8);
    if (d.length >= 6) out.push({ kind: 'cue6', q: d.slice(0, 6).join(' '), id: it.id, topic: it.topic });
    if (d.length >= 3) out.push({ kind: 'cue3', q: pick(d, 3, r).join(' '), id: it.id, topic: it.topic });
    if (d.length >= 2) out.push({ kind: 'cue2', q: pick(d, 2, r).join(' '), id: it.id, topic: it.topic });
    const g = shared(it.text, df, hi);
    if (g.length >= 2) out.push({ kind: 'gist', q: pick(g, 2, r).join(' '), id: it.id, topic: it.topic });
  }
  if (foreign.length >= 5) {
    for (let i = 0; i < perKind; i++) out.push({ kind: 'foreign', q: pick(foreign, 5, r).join(' '), id: -1, topic: -1 });
    for (let i = 0; i < perKind; i++) {
      const it = list[Math.floor(r() * list.length)], d = distinctive(it.text, df, 1);
      if (d.length) out.push({ kind: 'mixed', q: [d[0], ...pick(foreign, 4, r)].join(' '), id: -1, topic: -1 });
    }
  }
  return out;
}

/** grade(quiz, answers) → the numbers a recall claim reads: per kind, how many were asked and how many the mind got right.
 *  answers[i] = { refused, id } for quiz[i]; a cue is right when the answer quotes its own note, a refusal question when the mind refuses */
export function grade(quiz, answers) {
  const kinds = {};
  quiz.forEach((x, i) => {
    const a = answers[i], k = kinds[x.kind] || (kinds[x.kind] = { asked: 0, right: 0, refused: 0 });
    k.asked++;
    if (a && a.refused) k.refused++;
    if (a && (x.id >= 0 ? !a.refused && a.id === x.id : a.refused)) k.right++;
  });
  return kinds;
}
