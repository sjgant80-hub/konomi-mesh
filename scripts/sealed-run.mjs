// sealed-run.mjs — the measurement of konomi-mesh, claims K1–K3 (CLAIMS.md), on books no model was trained on.
//   node scripts/sealed-run.mjs [--bin seal|dev] [--per 80] [--out data/run.json]
// The corpus, the seeds, the model and the kernels are fixed by SEAL.json before the sealed run. The run records every number the page re-derives.
// Nothing here is tuned on the sealed bin: `--bin dev` is the development run on other books with the same code. K4 (the phone, in a real browser) is
// measured on the live page by scripts/phone-walk.js and recorded in data/k4.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pickBooks, corpusText } from '../tools/corpus.mjs';
import { parseCorpus, holdout } from '../src/text.mjs';
import * as M from '../src/mind.mjs';
import * as P from '../src/peer.mjs';
import TTT from '../vendor/organs/live-weights/ttt.mjs';
import { baseline } from '../vendor/organs/femto-cube/coordinator.mjs';
import { toBundle, fromBundle } from '../src/bundle.mjs';
import { existsSync } from 'node:fs';
import { buildStore, ask as storeAsk, denseTop } from '../src/store.mjs';
import { makeQuiz, grade } from '../src/quiz.mjs';
import * as L from '../src/ladder.mjs';
import * as ME from '../src/measure.mjs';
import * as MESH from '../src/mesh.mjs';
import { toKmind, fromKmind, layerSizes } from '../src/kbundle.mjs';
import { registry, encode as TemplateEncode } from '../src/template.mjs';
import { runnerFile } from './make-page.mjs';
import { spawnSync } from 'node:child_process';

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : a[i + 1]; };
const BIN = opt('--bin', 'seal'), OUT = opt('--out', BIN === 'seal' ? 'data/run.json' : 'data/dev-run.json'), MODEL = 'data/models/weave-text.json';
export const CFG = { round: 1, bin: BIN, books: 8, perBook: +opt('--per', 80), minParas: 250, seed: 'mesh-' + BIN, corpusSeed: 11, holdEvery: 3, perKind: 40, practise: { episodes: 40, steps: 400, seed: 5 },
  probes: 30, plannerQs: 24, books256: 256, books64: 64, pqIters: 8, meshN: [4, 8, 16, 32, 64], calib: 20, fanout: 32 };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const t0 = Date.now(), log = (...x) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...x);
const model = TTT.fromJSON(JSON.parse(readFileSync(MODEL, 'utf8')));
const index = JSON.parse(readFileSync('data/books-index.json', 'utf8'));
const title = (b) => ({ ...b, title: `${b.title.slice(0, 40)} ${b.pg}` });
const books = pickBooks(index, BIN, CFG.seed, CFG.books, CFG.minParas).map(title);
const other = pickBooks(index, BIN === 'seal' ? 'dev' : 'seal', 'mesh-other', 2, CFG.minParas).map(title);
const corpus = corpusText(books, CFG.perBook, CFG.corpusSeed), otherText = corpusText(other, 60, 3);
const { topics, items } = parseCorpus(corpus);
items.forEach((it) => { it.source = topics[it.topic]; });
const { read: backlog, held } = holdout(items, 'weave', CFG.holdEvery);
const run = { v: 'konomi-mesh-run/1', cfg: CFG, at: new Date().toISOString(), model: sha(readFileSync(MODEL)), corpus: { sha256: sha(corpus), topics, books: books.map((b) => b.pg), other: other.map((b) => b.pg), backlog: backlog.length, held: held.length, chars: backlog.reduce((s, x) => s + x.text.length, 0) } };
log('corpus', topics.length, 'topics', backlog.length, 'backlog', held.length, 'held');
const idTop = Math.max(...backlog.map((x) => x.id)), K = topics.length, dims = P.vocab(K), words = (m) => dims.map((d) => m[d.name]).join(' ');
const coord0 = baseline(M.COORD.prior);
const fresh = (m) => { m.coord = { ...coord0 }; m.asked = 0; m.escalated = 0; return m; };
const kindRight = (g, kinds) => { let r = 0, n = 0; for (const k of kinds) if (g[k]) { r += g[k].right; n += g[k].asked; } return n ? r / n : null; };
const CUES = ['cue6', 'cue3', 'cue2', 'gist'], REFUSE = ['foreign', 'mixed'];

// ---- the full mind: the weave, read, practised, with its big node built -------------------------------------------------------------------------------
// --cache <file>: the read, practised mind is kept as the weave's own bundle (exact, hashed) so that a later run of the rest need not read again
const CACHE = opt('--cache', null);
let mind;
if (CACHE && existsSync(CACHE)) {
  mind = fromBundle(JSON.parse(readFileSync(CACHE, 'utf8'))).mind;
  mind.items.forEach((it) => { it.source = topics[it.topic]; });
  run.read = { chars: mind.mem.chars, ms: 0, cached: true }; run.practise = { cached: true };
  log('the mind came from the cache', CACHE);
} else {
  mind = M.newMind({ model, topics, items: backlog, seed: 1 });
  const tr = Date.now(); M.readAll(mind); run.read = { chars: mind.mem.chars, ms: Date.now() - tr };
  log('read', run.read.chars, 'chars');
  const tp = Date.now(); const pr = await M.practise(mind, { ...CFG.practise }); run.practise = { ...pr, ms: Date.now() - tp };
  log('practised', JSON.stringify(run.practise));
  M.ask(fresh(mind), held[0].text, { force: 'big' });
  if (CACHE) writeFileSync(CACHE, JSON.stringify(toBundle(mind, {})));
}
run.weaveExportBytes = JSON.stringify(toBundle(mind, {})).length;

// ---- the stores and the quiz ---------------------------------------------------------------------------------------------------------------------------
const quiz = makeQuiz(backlog, { seed: 7, perKind: CFG.perKind, other: otherText });
run.quiz = { n: quiz.length, kinds: Object.fromEntries([...CUES, ...REFUSE].map((k) => [k, quiz.filter((x) => x.kind === k).length])) };
const sFull = buildStore(backlog, { mode: 'full' });
const tb = Date.now();
const s256 = buildStore(backlog, { mode: 'pq', k: CFG.books256, iters: CFG.pqIters, seed: 1 }), s64 = buildStore(backlog, { mode: 'pq', k: CFG.books64, iters: CFG.pqIters, seed: 1 });
run.books = { ms: Date.now() - tb, trainPoints256: null };
log('stores built');

// ---- one rung's session: the quiz put through the mind and its store, the records and the traffic that result -------------------------------------------
function sessionFor(rungId, m, st, force) {
  fresh(m);
  const answers = ME.recallRun(st, quiz), recs = [], traffic = [], routes = [];
  quiz.forEach((x, i) => {
    const r = M.ask(m, x.q, force ? { force } : {}), rt = r || { topic: 0, p: 0, escalated: false, ops: { tiny: 0, big: 0 } };
    routes.push(rt); recs.push(L.record(rungId, rt, answers[i], idTop));
    traffic.push(P.msg('ask', rt.topic, rt.p, rt.ops.tiny), P.msg('answer', rt.topic, rt.p, rt.ops.tiny));
  });
  return { answers, recs, traffic, routes };
}
const tpl = L.answerTemplate(K, idTop), reg = registry([tpl]);
const lap = sessionFor('laptop', mind, sFull, undefined);
const grown = P.grow(dims, lap.traffic.slice(0, 100)), tongue = { signs: grown.signs, nests: grown.nests };
const sessionBytes = (s) => L.session(s.recs, s.traffic, words, (m) => P.send(grown, dims, m), reg);
run.session = { laptop: sessionBytes(lap) };
const fullLayers = L.layersFull(mind, sFull, run.session.laptop);
run.layers = { laptop: fullLayers };
run.rungs = { laptop: { total: L.sumBytes(fullLayers), file: null } };

// ---- the rungs: descend, write the file, read it back, thaw, measure ------------------------------------------------------------------------------------
const KEYS = ['weights', 'state', 'tiny', 'big', 'planner', 'vectors', 'books', 'tongue', 'messages', 'answers'];
const sum = (l, ks) => ks.reduce((s, k) => s + l[k], 0);
const live = { laptop: { mind, store: sFull } };
for (const [rid, st, force] of [['phone', s256, undefined], ['node', s64, 'tiny']]) {
  const d = L.descend(mind, rid, { store: st, tongue }), file = toKmind(d.art), back = fromKmind(file), same = file && back && Buffer.compare(Buffer.from(toKmind(back)), Buffer.from(file)) === 0;
  const m = L.thaw(back), store = L.thawStore(back), ses = sessionFor(rid, m, store, force);
  const sb = sessionBytes(ses), sizes = layerSizes(file);
  run.session[rid] = sb;
  run.layers[rid] = { ...Object.fromEntries(Object.entries(sizes).filter(([k]) => k !== 'file')), messages: sb.tongueBytes, answers: sb.templateBytes };
  run.rungs[rid] = { total: sum(run.layers[rid], Object.keys(fullLayers)), file: sizes.file, reloadExact: !!same, k: d.art.store.k };
  live[rid] = { mind: m, store, force };
  log(rid, 'file', sizes.file, 'bytes', same ? 'reloads exactly' : 'RELOAD DIFFERS');
  if (rid === 'phone') run.sessionRecords = { sample: ses.recs.slice(0, 3) };
}
const modelKeys = KEYS;   // memory + model tier + messages + answers (no notes, no bookkeeping)
const withData = Object.keys(fullLayers);
for (const rid of ['phone', 'node']) {
  const f = run.layers.laptop, c = run.layers[rid];
  run.rungs[rid].mult = sum(f, modelKeys) / sum(c, modelKeys); run.rungs[rid].multAll = sum(f, withData) / sum(c, withData);
  run.rungs[rid].perLayer = Object.fromEntries(modelKeys.concat(['notes', 'meta']).map((k) => [k, c[k] ? f[k] / c[k] : null]));
  run.rungs[rid].bytesModel = sum(c, modelKeys); run.rungs[rid].bytesAll = sum(c, withData);
}
run.rungs.laptop.bytesModel = sum(fullLayers, modelKeys); run.rungs.laptop.bytesAll = sum(fullLayers, withData);
log('K1 phone', run.rungs.phone.mult.toFixed(2), 'node', run.rungs.node.mult.toFixed(2), 'allin', run.rungs.phone.multAll.toFixed(2), run.rungs.node.multAll.toFixed(2));

// ---- the offline runner: a separate process, no packages, the node file written to disk, the same questions
{
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/mesh-runner.mjs', runnerFile('.'));
  writeFileSync(BIN === 'seal' ? 'data/sample-node.kmind' : 'data/dev-node.kmind', Buffer.from(toKmind(L.descend(mind, 'node', { store: s64, tongue }).art)));
  const file = BIN === 'seal' ? 'data/sample-node.kmind' : 'data/dev-node.kmind';
  let same = 0, n = 0;
  for (const x of quiz.filter((_, i) => i % 10 === 0).slice(0, 12)) {
    const out = spawnSync(process.execPath, ['dist/mesh-runner.mjs', file, '--ask', x.q, '--json'], { encoding: 'utf8' });
    let j = null; try { j = JSON.parse(out.stdout.trim().split('\n').pop()); } catch { j = null; }
    const rec = ME.recallRun(live.node.store, [x])[0], o = M.ask(fresh(live.node.mind), x.q, { force: 'tiny' });
    n++; if (j && j.refused === rec.refused && j.answer === rec.answer && j.topic === (o ? String(topics[o.topic]).replace(/\s*\(.*$/, '') : null)) same++;
  }
  run.rungs.node.runnerSame = n && same === n ? 1 : 0; run.runner = { questions: n, same };
  log('runner', JSON.stringify(run.runner));
}

// ---- the trace: three questions through the laptop and the tiny node, with the answer records in bytes
{
  const pick = ['cue6', 'cue2', 'foreign'].map((k) => quiz.find((x) => x.kind === k)).filter(Boolean);
  run.trace = pick.map((x) => {
    const L1 = ME.recallRun(live.laptop.store, [x])[0], N1 = ME.recallRun(live.node.store, [x])[0];
    const rt = M.ask(fresh(live.node.mind), x.q, { force: 'tiny' }) || { topic: 0, p: 0, escalated: false, ops: { tiny: 0, big: 0 } };
    const rec = L.record('node', rt, N1, idTop), enc = TemplateEncode(reg, 'answer', rec);
    const show = (a) => (a.refused ? 'not in my memory' : a.quote.slice(0, 90) + (a.quote.length > 90 ? '…' : ''));
    return { q: x.q, kind: x.kind, laptop: show(L1), node: show(N1), jsonBytes: JSON.stringify(rec, null, 2).length, templateBytes: enc.length, hex: Array.from(enc, (b) => b.toString(16).padStart(2, '0')).join(' ') };
  });
}

// ---- K2: the compressed mind is still the grail ------------------------------------------------------------------------------------------------------
run.k2 = { rungs: {} };
const probes = held.slice(0, CFG.probes).map((h) => h.text);
for (const rid of ['laptop', 'phone', 'node']) {
  const { mind: m, store, force } = live[rid], gate = rid === 'node' ? 'tiny' : undefined;
  const ans = rid === 'laptop' ? lap.answers : ME.recallRun(store, quiz), g = grade(quiz, ans), dn = grade(quiz, ME.recallRun(store, quiz, { lexical: false })), lx = grade(quiz, ME.recallRun(store, quiz, { dense: false }));
  const r = { recall: { cues: kindRight(g, CUES), refuses: kindRight(g, REFUSE), byKind: g, grounded: ME.groundedShare(ans, store), denseOnly: { cues: kindRight(dn, CUES), refuses: kindRight(dn, REFUSE), byKind: dn }, wordsOnly: { cues: kindRight(lx, CUES) } } };
  r.route = ME.routeAcc(fresh(m), held, gate);
  r.adapt = { gain: ME.familiarityGain(m.mem, probes), chars: m.mem.chars };
  const reads = held.filter((h) => h.topic === held[0].topic).slice(0, 3).map((h) => h.text), pr2 = held.filter((h) => h.topic === held[0].topic).slice(3, 9).map((h) => h.text);
  r.adapt.continue = ME.continueGain(m.mem, reads, pr2);
  if (rid !== 'laptop') r.vectors = { recall10: ME.vectorRecall(sFull, store, held.slice(0, 60).map((h) => h.text), 10) };
  run.k2.rungs[rid] = r;
  log('K2', rid, JSON.stringify({ cues: r.recall.cues, refuses: r.recall.refuses, dense: r.recall.denseOnly.cues, route: r.route && r.route.acc, gain: r.adapt.gain }));
}
// the planner: the first move the world model picks, full against int8, on the same questions and keys
{
  const qs = held.slice(0, CFG.plannerQs); let same = 0, n = 0;
  for (let i = 0; i < qs.length; i++) {
    const A = await M.decide(mind, qs[i].text, 11 + i), B = await M.decide(live.phone.mind, qs[i].text, 11 + i);
    n++; if (A.action === B.action) same++;
  }
  run.k2.planner = { n, same: same / n };
  log('K2 planner', JSON.stringify(run.k2.planner));
}

// ---- K3: the mesh --------------------------------------------------------------------------------------------------------------------------------------------
const single = live.node.store, books64 = single.model, calib = makeQuiz(backlog, { seed: 99, perKind: CFG.calib, other: otherText });
run.k3 = { rows: [], single: { n: backlog.length } };
for (const N of CFG.meshN) {
  const nodes = MESH.split(backlog, N, 0).map((s, i) => MESH.makeNode(i, s, { K, model: books64, seed: 1 })).filter(Boolean);
  const cal = []; for (const c of calib) for (const n of nodes) cal.push({ ...MESH.reply(n, c.q).meaning });
  const g2 = P.grow(dims, cal.slice(0, 200));
  let agree = 0, rightMesh = 0, rightOne = 0, nAns = 0, refMesh = 0, refOne = 0, nRef = 0, lossless = 0, msgs = 0, tongueB = 0, wordsB = 0, replyBytes = 0;
  for (const x of quiz) {
    const reps = nodes.map((n) => MESH.reply(n, x.q)), wire = reps.map((r) => P.send(g2, dims, r.meaning)), dec = wire.map((b) => P.receive(g2, dims, b));
    reps.forEach((r, i) => { if (JSON.stringify(dec[i]) === JSON.stringify(r.meaning)) lossless++; tongueB += wire[i].length; wordsB += new TextEncoder().encode(words(r.meaning)).length; msgs++; });
    const gt = MESH.gather(dec), one = storeAsk(single, x.q), meshId = gt.refused ? -1 : reps[gt.winner].id;
    if ((gt.refused && one.refused) || (!gt.refused && !one.refused && meshId === one.id)) agree++;
    if (x.id >= 0) { nAns++; if (meshId === x.id) rightMesh++; if (one.id === x.id) rightOne++; } else { nRef++; if (gt.refused) refMesh++; if (one.refused) refOne++; }
    if (!gt.refused) replyBytes += 2;
  }
  const perNode = tongueB / msgs, nodeBytes = nodes.reduce((s, n) => s + n.tinyBytes + n.bytes.vectors + n.bytes.books + n.bytes.words, 0) / nodes.length;
  run.k3.rows.push({ N, nodes: nodes.length, agree: agree / quiz.length, right: rightMesh / nAns, rightOne: rightOne / nAns, refuse: refMesh / nRef, refuseOne: refOne / nRef, lossless: lossless / msgs,
    tongueBytesPerMsg: perNode, wordsBytesPerMsg: wordsB / msgs, ratio: wordsB / tongueB, bitRatio: P.ratio(dims, cal.slice(0, 200), g2), perQuestionBytes: tongueB / quiz.length, nodeBytes, hops: MESH.hops(N, CFG.fanout), tree: MESH.treeBytes(N, perNode) });
  log('K3 N', N, JSON.stringify(run.k3.rows[run.k3.rows.length - 1]));
}
run.k3.projected = [1e3, 1e6, 1e9].map((N) => ({ N, hops: MESH.hops(N, CFG.fanout), ...MESH.treeBytes(N, run.k3.rows[run.k3.rows.length - 1].tongueBytesPerMsg) }));
run.seconds = Math.round((Date.now() - t0) / 1000);
mkdirSync('data', { recursive: true }); writeFileSync(OUT, JSON.stringify(run));
log('wrote', OUT);
