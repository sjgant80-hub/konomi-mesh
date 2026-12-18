// measure.mjs — the measures the claims and the page read, each over any mind and any store, so the full mind and every smaller one are judged by the same code.
//   routeAcc(mind, held, force)       how often the mind names the right topic of notes it has not seen (force 'tiny' | 'big' | undefined for the gate)
//   recallRun(store, quiz, opt)       the quiz put to a store: the answers, then grade() reads them
//   groundedShare(answers, store)     how many of the answers' quotations are word for word in the notes
//   vectorRecall(a, b, texts, k)      of the k nearest notes by one store's vectors, the share that the other store's vectors also find
//   familiarityGain(mem, probes)      how much easier the memory makes unseen notes than a layer that has read nothing: (fresh − carried) / fresh bits per character
//   continueGain(mem, reads, probes)  the memory reads `reads` and the gain on `probes` is taken before and after, on a copy (the memory itself is left alone)
// Pure and total: a bad input yields null (or 0 for an empty set), never an exception.
import { ask as mindAsk } from './mind.mjs';
import { probe, read } from './memory.mjs';
import { ask as storeAsk, denseTop } from './store.mjs';
import { quotesGrounded } from './ground.mjs';

/** routeAcc(mind, held, force) → { n, acc, escalated } over held notes [{ text, topic }] */
export function routeAcc(mind, held, force) {
  if (!mind || !Array.isArray(held) || !held.length) return null;
  let right = 0, esc = 0, n = 0;
  for (const q of held) {
    const a = mindAsk(mind, q.text, force ? { force } : {});
    if (!a) continue;
    n++; if (a.topic === q.topic) right++; if (a.escalated) esc++;
  }
  return n ? { n, acc: right / n, escalated: esc / n } : null;
}

/** recallRun(store, quiz, opt) → one answer per question */
export const recallRun = (store, quiz, opt = {}) => quiz.map((x) => storeAsk(store, x.q, opt));

/** groundedShare(answers, store) → the share of the answers that quote the notes word for word (a refusal quotes nothing and counts as grounded) */
export function groundedShare(answers, store) {
  if (!Array.isArray(answers) || !answers.length) return null;
  let ok = 0;
  for (const a of answers) if (a && quotesGrounded(a.answer, a.refused ? [] : [store.items.find((it) => it.id === a.id)].filter(Boolean)).ok) ok++;
  return ok / answers.length;
}

/** vectorRecall(a, b, texts, k) → the mean share of the k nearest notes by store a that store b also names */
export function vectorRecall(a, b, texts, k = 10) {
  if (!a || !b || !Array.isArray(texts) || !texts.length) return null;
  let s = 0;
  for (const t of texts) { const x = denseTop(a, t, k), y = new Set(denseTop(b, t, k)); s += x.length ? x.filter((i) => y.has(i)).length / x.length : 0; }
  return s / texts.length;
}

/** familiarityGain(mem, probes) → the mean of (fresh − carried) / fresh over the probe texts */
export function familiarityGain(mem, probes) {
  if (!mem) return null;
  if (!mem.snap) return null;
  if (!Array.isArray(probes)) return null;
  let s = 0, n = 0;
  for (const p of probes) { const c = probe(mem, p, 'carried'); if (c) { const f = probe(mem, p, 'fresh'); s += (f.bits - c.bits) / f.bits; n++; } }
  return n ? s / n : null;
}

/** continueGain(mem, reads, probes) → { before, after } the gain on the probes before and after the memory reads `reads` */
export function continueGain(mem, reads, probes) {
  const before = familiarityGain(mem, probes), copy = { ...mem };
  for (const t of reads) read(copy, t);
  return { before, after: familiarityGain(copy, probes) };
}
