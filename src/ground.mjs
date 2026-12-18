// ground.mjs — the grounded recall of the mind: an answer is a quotation or a refusal, never a guess. Ported from the estate's grounded-chat kernel
// (the retrieve → ground → verify turn), without the part that talks to a model: here the answer is the best sentence of the best note, word for word.
//   terms(text)                 the content words of a text, light-stemmed
//   buildIndex(docs) / search   BM25 over notes
//   coverage(question, text)    the share of the question's words that a text holds
//   rank(question, cands, opt)  one list from many retrievers: no duplicates, ranked by coverage, only what covers enough of the question
//   quoteOf(text, question)     the one sentence of a note that covers the question best, verbatim
//   quotesGrounded / isRefusal  the check on any answer: every quotation is word for word in a note, a refusal is a refusal
// Pure and total: hostile input (a toxic toString, getters, non-arrays) never throws.
const STOP = new Set(('a an and are as at be but by do does did for from had has have how i if in into is it its me my of on or our so that the their them then there these they this to us was we were what when where which who why will with you your about can could would should tell said say any all not no yes ok been being more most some than too very just also like get got let one two').split(/\s+/));
const uniq = (a) => [...new Set(a)];
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const norm = (s) => str(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** terms(text) → the words of a text, lower case, plural s dropped, stop words and one- or two-letter fragments left out */
export function terms(text) {
  const out = [];
  for (let w of str(text).toLowerCase().match(/[a-z0-9]+/g) || []) {
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    if (w.length < 3 && !/^\d+$/.test(w)) continue;
    if (STOP.has(w)) continue;
    out.push(w);
  }
  return out;
}

/** buildIndex(docs) → a BM25 index over [{ text }] */
export function buildIndex(docs) {
  const list = arr(docs), post = new Map(), len = new Array(list.length);
  let total = 0;
  list.forEach((d, i) => {
    const t = terms(prop(d, 'text')), tf = new Map();
    len[i] = t.length; total += t.length;
    for (const w of t) tf.set(w, (tf.get(w) || 0) + 1);
    for (const [w, c] of tf) { if (!post.has(w)) post.set(w, []); post.get(w).push([i, c]); }
  });
  return { n: list.length, post, len, avg: total / (list.length || 1) };
}

/** search(index, query, n) → [{ i, score }] best first */
export function search(index, query, n = 20) {
  if (!index || !(index.post instanceof Map)) return [];
  const k1 = 1.2, b = 0.75, sc = new Map();
  for (const w of uniq(terms(query))) {
    const p = index.post.get(w);
    if (!p) continue;
    const idf = Math.log(1 + (index.n - p.length + 0.5) / (p.length + 0.5));
    for (const [i, c] of p) sc.set(i, (sc.get(i) || 0) + (idf * c) / (c + k1 * (1 - b + (b * index.len[i]) / index.avg)));
  }
  return [...sc.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, n).map(([i, score]) => ({ i, score }));
}

/** coverage(question, text) → the share of the question's distinct words that the text holds, 0 to 1 */
export function coverage(question, text) {
  const q = uniq(terms(question));
  if (!q.length) return 0;
  const have = new Set(terms(text));
  return q.filter((w) => have.has(w)).length / q.length;
}

/** rank(question, cands, { n, minCoverage }) → the candidates [{ text, … }] without duplicates, best coverage first (the retriever's own order breaks a
 *  tie), only those covering at least minCoverage of the question, at most n */
export function rank(question, cands, { n = 5, minCoverage = 0.5 } = {}) {
  const seen = new Set(), out = [];
  arr(cands).forEach((c, pos) => {
    const text = prop(c, 'text');
    if (typeof text !== 'string' || !text.trim()) return;
    const key = text.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (seen.has(key)) return;
    seen.add(key);
    const cov = coverage(question, text);
    if (cov >= minCoverage) out.push({ ...c, text, coverage: cov, pos });
  });
  out.sort((a, b) => b.coverage - a.coverage || a.pos - b.pos);
  return out.slice(0, Math.max(0, Number(n) || 0));
}

/** sentences(text) → the sentences of a text, each as it is written */
export function sentences(text) {
  const t = str(text).replace(/\s+/g, ' ').trim();
  return t ? t.split(/(?<=[.!?;:])\s+/) : [];
}

/** quoteOf(text, question) → the sentence of the text that covers the question best (the earlier one on a tie), word for word, or '' */
export function quoteOf(text, question) {
  let best = '', bc = -1;
  for (const s of sentences(text)) { const c = coverage(question, s); if (c > bc) { bc = c; best = s; } }
  return best;
}

/** quotesIn(answer) → the segments the answer puts in quotation marks, three words or longer */
export function quotesIn(answer) {
  const out = [];
  for (const m of str(answer).matchAll(/["“”]([^"“”\n]{1,600}?)["“”]/g)) if (norm(m[1]).split(' ').length >= 3) out.push(m[1]);
  return out;
}

export const REFUSAL = 'That is not in my memory.';
/** isRefusal(answer) → whether the answer is the refusal */
export const isRefusal = (answer) => norm(answer).startsWith(norm(REFUSAL));

/** quotesGrounded(answer, notes) → { ok, ungrounded }: every quotation of the answer is word for word inside one of the notes' texts */
export function quotesGrounded(answer, notes) {
  const hays = arr(notes).map((c) => norm(prop(c, 'text')));
  const bad = quotesIn(answer).filter((q) => !hays.some((h) => h.includes(norm(q))));
  return { ok: bad.length === 0, ungrounded: bad };
}
