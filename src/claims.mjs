// claims.mjs — this build's claims, each a verdict worked out from the recorded run and nothing else. A claim with no run behind it is
// PENDING (pass: null): never passed, never failed, by default. The bars are fixed here BEFORE the sealed run (node scripts/seal.mjs
// freezes this file). Every claim measures the compressed mind against the full one on the user's own notes.
//   CLAIMS                the claims: an id, a name, the bar in words, and checks [{ a, b, f, op, bar }]
//   verdicts(run)         → [{ id, name, bar, pass, result }]
//   receipts(run)         → the page's receipts: [{ was, now, label }], or [] while nothing is measured
// A check reads fields of the run by path. f: 'abs' (a), 'diff' (a − b), 'ratio' (a / b). op: '>=' '<=' '==='.
// Pure and total.
const get = (o, path) => { try { return String(path).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); } catch { return undefined; } };
const num = (x) => typeof x === 'number' && Number.isFinite(x);

/** value(run, c) → the number a check looks at, or NaN when the run does not have it */
export function value(run, c) {
  const a = get(run, c.a), b = c.b === undefined ? 0 : get(run, c.b);
  if (c.f === 'abs') return typeof a === 'boolean' ? Number(a) : a;
  if (!num(a) || !num(b)) return NaN;
  return c.f === 'diff' ? a - b : c.f === 'ratio' ? a / b : NaN;
}
/** holds(v, op, bar) → whether v meets the bar; false for anything that is not a number */
export function holds(v, op, bar) {
  if (!num(v)) return false;
  return op === '>=' ? v >= bar : op === '<=' ? v <= bar : op === '===' ? v === bar : false;
}
const abs = (a, op, bar) => ({ a, f: 'abs', op, bar });
const diff = (a, b, op, bar) => ({ a, b, f: 'diff', op, bar });
const ratio = (a, b, op, bar) => ({ a, b, f: 'ratio', op, bar });

export const CLAIMS = [
  { id: 'K1', name: 'The compressed mind is far smaller than the grail', bar: 'on the sealed books, counting the memory weights and state, the small and big nodes, the planner, the memory vectors with their books, the messages and the answers, each as bytes in the real file: the phone mind is at least 4× smaller than the laptop mind and the tiny-node mind at least 8× smaller; the memory vectors are at least 200× smaller; messages at least 7× and answers at least 15× smaller; the files read back byte for byte, and the offline runner, a separate process with no packages, answers the same as the mind in the page; the tiny node file is under 4 MiB',
    run: 'rungs', checks: [ratio('rungs.laptop.bytesModel', 'rungs.phone.bytesModel', '>=', 4), ratio('rungs.laptop.bytesModel', 'rungs.node.bytesModel', '>=', 8), ratio('layers.laptop.vectors', 'layers.node.vectors', '>=', 200),
      ratio('layers.laptop.messages', 'layers.phone.messages', '>=', 7), ratio('layers.laptop.answers', 'layers.phone.answers', '>=', 15), abs('rungs.phone.reloadExact', '===', 1), abs('rungs.node.reloadExact', '===', 1), abs('rungs.node.runnerSame', '===', 1), abs('rungs.node.file', '<=', 4194304)] },
  { id: 'K2', name: 'The compressed mind is still the grail', bar: 'on your notes the smaller minds recall and adapt within a stated cost of the laptop mind: finds the note from a few of its words within 1/32 (phone) and 1/16 (node); refuses what it should not know at least 15 times in 16 and never less than the laptop by more than 1/64; every quotation is word for word; the memory keeps at least 7/8 of its help on unseen notes and still adapts after the file is read back; the phone routes within 1/32 and the tiny node within 3/16 of the laptop; the planner picks the same first move at least 7 times in 8; and the cost of the lossy vectors alone, with the word index switched off, is stated: within 1/4 of the laptop on the phone and within 7/16 on the tiny node',
    run: 'k2', checks: [diff('k2.rungs.laptop.recall.cues', 'k2.rungs.phone.recall.cues', '<=', 0.03125), diff('k2.rungs.laptop.recall.cues', 'k2.rungs.node.recall.cues', '<=', 0.0625), abs('k2.rungs.phone.recall.refuses', '>=', 0.9375), abs('k2.rungs.node.recall.refuses', '>=', 0.9375),
      diff('k2.rungs.laptop.recall.refuses', 'k2.rungs.node.recall.refuses', '<=', 0.015625), abs('k2.rungs.laptop.recall.grounded', '===', 1), abs('k2.rungs.phone.recall.grounded', '===', 1), abs('k2.rungs.node.recall.grounded', '===', 1),
      ratio('k2.rungs.phone.adapt.gain', 'k2.rungs.laptop.adapt.gain', '>=', 0.875), ratio('k2.rungs.node.adapt.gain', 'k2.rungs.laptop.adapt.gain', '>=', 0.875), diff('k2.rungs.phone.adapt.continue.after', 'k2.rungs.phone.adapt.continue.before', '>=', 0.0009765625),
      diff('k2.rungs.laptop.route.acc', 'k2.rungs.phone.route.acc', '<=', 0.03125), diff('k2.rungs.laptop.route.acc', 'k2.rungs.node.route.acc', '<=', 0.1875), abs('k2.planner.same', '>=', 0.875), diff('k2.rungs.laptop.recall.denseOnly.cues', 'k2.rungs.phone.recall.denseOnly.cues', '<=', 0.25), diff('k2.rungs.laptop.recall.denseOnly.cues', 'k2.rungs.node.recall.denseOnly.cues', '<=', 0.4375)] },
  { id: 'K3', name: 'A mesh answers like one node, in two bytes a reply', bar: 'N sovereign nodes, each holding only its share of your notes, give the same answer as one node holding all of them at least 15 times in 16, at 8 and at 32 nodes; each reply travels in the tongue in at most 2.5 bytes and at least 7× fewer than the same reply in words, and reads back exactly; the bytes a node sends do not grow from 4 to 64 nodes (within 1/8)',
    run: 'k3', checks: [abs('k3.rows.1.agree', '>=', 0.9375), abs('k3.rows.3.agree', '>=', 0.9375), abs('k3.rows.1.lossless', '===', 1), abs('k3.rows.3.lossless', '===', 1), abs('k3.rows.3.tongueBytesPerMsg', '<=', 2.5), ratio('k3.rows.3.wordsBytesPerMsg', 'k3.rows.3.tongueBytesPerMsg', '>=', 7),
      ratio('k3.rows.4.tongueBytesPerMsg', 'k3.rows.0.tongueBytesPerMsg', '<=', 1.125), abs('k3.rows.3.refuse', '>=', 0.9375)] },
  { id: 'K4', name: 'It runs at a phone, with touch, under a stated size', bar: 'in a real browser at a 375-pixel-wide phone viewport with touch emulation: the page does not scroll sideways, every control is at least 44 pixels, the whole flow (build, slide every rung, ask, export, load the file back) works and the loaded file gives the same answer, and the page makes no network call; the phone file and the tiny-node file, read in that run, are each under 1 MiB',
    run: 'k4', checks: [abs('k4.viewport', '<=', 390), abs('k4.touch', '===', 1), abs('k4.overflow', '===', 0), abs('k4.tapMin', '>=', 44), abs('k4.flowOk', '===', 1), abs('k4.sameAnswer', '===', 1), abs('k4.netCalls', '===', 0), abs('k4.phoneFile', '<=', 1048576), abs('k4.nodeFile', '<=', 1048576)] },
];

const present = (run, c) => run != null && typeof run === 'object' && get(run, c.run) != null;

export function verdicts(run) {
  return CLAIMS.map((c) => {
    if (!present(run, c)) return { id: c.id, name: c.name, bar: c.bar, pass: null, result: 'the run has not been made' };
    const vs = c.checks.map((k) => value(run, k)), ok = c.checks.every((k, i) => holds(vs[i], k.op, k.bar));
    return { id: c.id, name: c.name, bar: c.bar, pass: ok, result: c.checks.map((k, i) => `${k.a}${k.b ? ' vs ' + k.b : ''} = ${num(vs[i]) ? Number(vs[i].toFixed(4)) : 'missing'}`).join(' · ') };
  });
}

const f2 = (x) => (num(x) ? x.toFixed(2) : '?');
const p0 = (x) => (num(x) ? `${Math.round(100 * x)}%` : '?');
const kb = (x) => (num(x) ? (x >= 1048576 ? `${(x / 1048576).toFixed(2)} MB` : `${Math.round(x / 1024)} KB`) : '?');
export function receipts(run) {
  const out = [], rungs = get(run, 'rungs'), k2 = get(run, 'k2'), k3 = get(run, 'k3'), k4 = get(run, 'k4');
  if (rungs && rungs.laptop && rungs.phone && rungs.node) out.push({ was: kb(rungs.laptop.bytesModel), now: kb(rungs.node.bytesModel), label: `the mind's memory, models and messages: the laptop's, then the tiny node's, ${f2(rungs.laptop.bytesModel / rungs.node.bytesModel)}× smaller, read back byte for byte (K1)` });
  if (k2 && k2.rungs && k2.rungs.laptop && k2.rungs.node) out.push({ was: p0(k2.rungs.laptop.recall.cues), now: p0(k2.rungs.node.recall.cues), label: 'finds the note from a few of its words: the laptop, then the tiny node; every quotation word for word (K2)' });
  if (k3 && Array.isArray(k3.rows) && k3.rows[3]) out.push({ was: f2(k3.rows[3].wordsBytesPerMsg) + ' B', now: f2(k3.rows[3].tongueBytesPerMsg) + ' B', label: `a reply from each of ${k3.rows[3].N} nodes in words, then in the tongue; the mesh gives the same answer as one node ${p0(k3.rows[3].agree)} of the time (K3)` });
  if (k4) out.push({ was: String(k4.actions), now: String(k4.netCalls), label: `actions at a ${k4.viewport}-pixel phone viewport with touch, then network calls made (K4)` });
  return out;
}

export default { CLAIMS, verdicts, receipts, value, holds };
