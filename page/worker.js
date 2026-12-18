// worker.js — the mind's runtime inside the page. It runs after the kernels (SOURCES) in the same scope, so the code that answers here is the
// gated code. The page talks to it by messages; nothing in here can reach the network (those doors are shut and counted).
// One build makes the whole ladder: the full mind, then each smaller rung written as its own file, read back, thawed and measured, on YOUR notes.
const post = (m) => self.postMessage(m);
const net = { calls: 0 };
for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts']) {
  if (self[k]) self[k] = function () { net.calls++; post({ net: net.calls }); throw new Error('the mind makes no network calls'); };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const say = (stage, frac, msg) => post({ progress: { stage, frac, msg } });
const ST = { built: false, meshes: new Map() };
const KEYS = ['weights', 'state', 'tiny', 'big', 'planner', 'vectors', 'books', 'tongue', 'messages', 'answers'];
const ALL = KEYS.concat(['notes', 'meta']);
const sum = (l, ks) => ks.reduce((s, k) => s + (l[k] || 0), 0);
const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join(' ');
const nameOf = (t) => (ST.topics[t] || '').replace(/\s*\(.*$/, '');
const kinds = (g, ks) => { let r = 0, n = 0; for (const k of ks) if (g[k]) { r += g[k].right; n += g[k].asked; } return n ? r / n : null; };
const CUES = ['cue6', 'cue3', 'cue2', 'gist'], REFUSE = ['foreign', 'mixed'];
const fresh = (m) => { m.coord = { ...ST.coord0 }; m.asked = 0; m.escalated = 0; return m; };

function recordsFor(rungId, mind, store, force) {
  fresh(mind);
  const answers = MEASURE.recallRun(store, ST.quiz), recs = [], traffic = [];
  ST.quiz.forEach((x, i) => {
    const r = MIND.ask(mind, x.q, force ? { force } : {}), rt = r || { topic: 0, p: 0, escalated: false, ops: { tiny: 0, big: 0 } };
    recs.push(LADDER.record(rungId, rt, answers[i], ST.idTop));
    traffic.push(PEER.msg('ask', rt.topic, rt.p, rt.ops.tiny), PEER.msg('answer', rt.topic, rt.p, rt.ops.tiny));
  });
  return { answers, recs, traffic };
}

const handlers = {
  async build({ text, readCap, episodes }) {
    ST.meshes = new Map(); ST.built = false;
    const parsed = TEXT.parseCorpus(text);
    if (parsed.topics.length < 2) return { error: 'Give it at least two topics: a heading line (### Name) before each group of notes.' };
    if (parsed.topics.length > PEER.MAX_TOPICS) return { error: `The tongue carries up to ${PEER.MAX_TOPICS} topics; this has ${parsed.topics.length}.` };
    parsed.items.forEach((it) => { it.source = parsed.topics[it.topic]; });
    const { read: backlog, held } = TEXT.holdout(parsed.items, 'konomi', 4);
    if (backlog.length < 24 || held.length < 4) return { error: `Give it at least 32 notes (it holds a quarter back to test itself); this has ${parsed.items.length}.` };
    Object.assign(ST, { topics: parsed.topics, backlog, held, K: parsed.topics.length });
    ST.dims = PEER.vocab(ST.K); ST.words = (m) => ST.dims.map((d) => m[d.name]).join(' ');
    ST.coord0 = FC_COORD.baseline(MIND.COORD.prior);
    const model = LW_TTT.fromJSON(DATA.model);
    const mind = MIND.newMind({ model, topics: parsed.topics, items: backlog, seed: 3 });
    if (!mind) return { error: 'Could not build a mind from that.' };
    // 1. read: the memory carries what it reads; the small node learns from it
    const cap = readCap || 40000, todo = []; let chars = 0;
    for (const it of backlog) { if (chars >= cap) break; todo.push(it); chars += it.text.length; }
    const turns = TEXT.chunks(todo, 2500); let n = 0;
    for (const turn of turns) { MIND.readItems(mind, turn, false); n++; say('read', n / turns.length, `Reading: turn ${n} of ${turns.length}, ${mind.mem.chars.toLocaleString('en-GB')} characters in memory.`); await tick(); }
    MIND.learn(mind);
    ST.readChars = mind.mem.chars; ST.unread = backlog.length - mind.readIds.length;
    // 2. practise: the planner learns what reading does to the mind
    await MIND.practise(mind, { episodes: episodes || 8, steps: 200, seed: 5, progress: async (e, k) => { say('practise', e / k, `Practising: episode ${e} of ${k}.`); await tick(); } });
    MIND.ask(fresh(mind), held[0].text, { force: 'big' });
    ST.mind = mind;
    // 3. the stores and the quiz made from your own notes
    ST.quiz = QUIZ.makeQuiz(backlog, { seed: 7, perKind: Math.min(14, Math.max(4, Math.floor(backlog.length / 6))), other: DATA.foreign });
    say('stores', 0.1, 'Cutting the memory vectors to 12 bytes: books of 256.'); await tick();
    const sFull = STORE.buildStore(backlog, { mode: 'full' });
    const s256 = STORE.buildStore(backlog, { mode: 'pq', k: 256, iters: 6, seed: 1, maxTrain: 1400 });
    say('stores', 0.6, 'Cutting the memory vectors to 12 bytes: books of 64.'); await tick();
    const s64 = STORE.buildStore(backlog, { mode: 'pq', k: 64, iters: 6, seed: 1, maxTrain: 1400 });
    // 4. the traffic, the tongue grown from it, and the laptop's own layers
    say('rungs', 0.1, 'Putting your notes through the laptop mind.'); await tick();
    ST.idTop = Math.max(...backlog.map((x) => x.id)); const tpl = LADDER.answerTemplate(ST.K, ST.idTop); ST.reg = TEMPLATE.registry([tpl]);
    const lap = recordsFor('laptop', mind, sFull, undefined);
    ST.grown = PEER.grow(ST.dims, lap.traffic.slice(0, 100)); ST.tongue = { signs: ST.grown.signs, nests: ST.grown.nests };
    const sessionOf = (s) => LADDER.session(s.recs, s.traffic, ST.words, (m) => PEER.send(ST.grown, ST.dims, m), ST.reg);
    const lapSession = sessionOf(lap), fullLayers = LADDER.layersFull(mind, sFull, lapSession);
    ST.layers = { laptop: fullLayers }; ST.sessions = { laptop: lapSession };
    ST.live = { laptop: { mind, store: sFull } }; ST.files = {}; ST.arts = {};
    const probes = held.slice(0, 6).map((h) => h.text);
    const quality = {};
    const measure = (rid, m, store, force) => {
      const ans = rid === 'laptop' ? lap.answers : MEASURE.recallRun(store, ST.quiz), g = QUIZ.grade(ST.quiz, ans);
      const dn = QUIZ.grade(ST.quiz, MEASURE.recallRun(store, ST.quiz, { lexical: false }));
      const route = MEASURE.routeAcc(fresh(m), held, force);
      return { cues: kinds(g, CUES), refuses: kinds(g, REFUSE), grounded: MEASURE.groundedShare(ans, store), denseCues: kinds(dn, CUES), route: route && route.acc, escalated: route && route.escalated, gain: MEASURE.familiarityGain(m.mem, probes) };
    };
    quality.laptop = measure('laptop', mind, sFull, undefined);
    let step = 0;
    for (const [rid, st, force] of [['phone', s256, undefined], ['node', s64, 'tiny']]) {
      say('rungs', 0.2 + 0.35 * step, `Writing the ${LADDER.RUNGS[rid].title.toLowerCase()} mind as one file, reading it back, and putting your notes through it.`); await tick();
      const d = LADDER.descend(mind, rid, { store: st, tongue: ST.tongue }), file = KBUNDLE.toKmind(d.art), back = KBUNDLE.fromKmind(file);
      if (!file || !back) return { error: 'The ' + rid + ' file did not write.' };
      const m = LADDER.thaw(back), store = LADDER.thawStore(back), ses = recordsFor(rid, m, store, force), sb = sessionOf(ses), sizes = KBUNDLE.layerSizes(file);
      ST.sessions[rid] = sb; ST.files[rid] = file; ST.arts[rid] = back; ST.live[rid] = { mind: m, store, force };
      ST.layers[rid] = { ...Object.fromEntries(Object.entries(sizes).filter(([k]) => k !== 'file')), messages: sb.tongueBytes, answers: sb.templateBytes, file: sizes.file };
      quality[rid] = measure(rid, m, store, force);
      quality[rid].vectors = MEASURE.vectorRecall(sFull, store, held.slice(0, 40).map((h) => h.text), 10);
      step++; await tick();
    }
    // the planner: the first move the world model picks, full against int8
    const qs = held.slice(0, 6); let same = 0;
    for (let i = 0; i < qs.length; i++) { const A = await MIND.decide(mind, qs[i].text, 11 + i), B = await MIND.decide(ST.live.phone.mind, qs[i].text, 11 + i); if (A.action === B.action) same++; }
    quality.planner = { n: qs.length, same: same / qs.length };
    ST.quality = quality; ST.built = true;
    return summary();
  },
  async ask({ text, rung }) {
    if (!ST.built) return { error: 'Build the mind first.' };
    const L = ST.live[rung]; if (!L) return { error: 'That rung is not built.' };
    const rec = STORE.ask(L.store, text), r = MIND.ask(L.mind, text, L.force ? { force: L.force } : {});
    const rt = r || { topic: 0, p: 0, escalated: false, ops: { tiny: 0, big: 0 }, tiny: { topic: 0, p: 0 } };
    const as = L.rungId || rung;   // a mind loaded from a file answers as the rung the file was written for
    const record = LADDER.record(as, rt, rec, ST.idTop), meaning = PEER.msg('answer', rt.topic, rt.p, rt.ops.tiny);
    const tb = as === 'laptop' ? null : PEER.send(ST.grown, ST.dims, meaning), tpl = TEMPLATE.encode(ST.reg, 'answer', record);
    return {
      rung: as, refused: rec.refused, answer: rec.answer, quote: rec.quote, source: rec.source, topic: nameOf(rt.topic), p: rt.p, escalated: rt.escalated, h: rt.h, thr: rt.thr, ops: rt.ops,
      coverage: rec.coverage, record, bytes: { json: TEMPLATE.plainBytes(record), template: tpl ? tpl.length : 0, tongue: tb ? tb.length : 0, words: new TextEncoder().encode(ST.words(meaning)).length, hex: tpl ? hex(tpl) : '', tongueHex: tb ? hex(tb) : '' },
    };
  },
  async mesh({ N }) {
    if (!ST.built) return { error: 'Build the mind first.' };
    if (ST.meshes.has(N)) return ST.meshes.get(N).summary;
    const single = ST.live.node.store, books = single.model;
    const nodes = MESH.split(ST.backlog, N, 0).map((s, i) => MESH.makeNode(i, s, { K: ST.K, model: books, seed: 1 })).filter(Boolean);
    if (nodes.length < 2) return { error: 'Too few notes for that many nodes.' };
    const calib = QUIZ.makeQuiz(ST.backlog, { seed: 99, perKind: 8, other: DATA.foreign }), cal = [];
    for (const c of calib) for (const n of nodes) cal.push({ ...MESH.reply(n, c.q).meaning });
    const grown = PEER.grow(ST.dims, cal.slice(0, 200));
    let agree = 0, right = 0, rightOne = 0, nAns = 0, refuse = 0, nRef = 0, lossless = 0, msgs = 0, tb = 0, wb = 0;
    for (const x of ST.quiz) {
      const reps = nodes.map((n) => MESH.reply(n, x.q)), wire = reps.map((r) => PEER.send(grown, ST.dims, r.meaning)), dec = wire.map((b) => PEER.receive(grown, ST.dims, b));
      reps.forEach((r, i) => { if (JSON.stringify(dec[i]) === JSON.stringify(r.meaning)) lossless++; tb += wire[i].length; wb += new TextEncoder().encode(ST.words(r.meaning)).length; msgs++; });
      const g = MESH.gather(dec), one = STORE.ask(single, x.q), id = g.refused ? -1 : reps[g.winner].id;
      if ((g.refused && one.refused) || (!g.refused && !one.refused && id === one.id)) agree++;
      if (x.id >= 0) { nAns++; if (id === x.id) right++; if (one.id === x.id) rightOne++; } else { nRef++; if (g.refused) refuse++; }
    }
    const perNode = tb / msgs, bytes = nodes.reduce((s, n) => s + n.tinyBytes + n.bytes.vectors + n.bytes.books + n.bytes.words, 0) / nodes.length;
    const summary = { N, nodes: nodes.length, agree: agree / ST.quiz.length, right: right / nAns, rightOne: rightOne / nAns, refuse: refuse / nRef, lossless: lossless / msgs, tongueBytes: perNode, wordsBytes: wb / msgs, nodeBytes: bytes,
      hops: MESH.hops(N, 32), projected: [1e3, 1e6, 1e9].map((n) => ({ N: n, hops: MESH.hops(n, 32), ...MESH.treeBytes(n, perNode) })), questions: ST.quiz.length };
    ST.meshes.set(N, { nodes, grown, summary });
    return summary;
  },
  async meshAsk({ N, text }) {
    const M = ST.meshes.get(N); if (!M) return { error: 'Run the mesh first.' };
    const reps = M.nodes.map((n) => MESH.reply(n, text)), wire = reps.map((r) => PEER.send(M.grown, ST.dims, r.meaning)), dec = wire.map((b) => PEER.receive(M.grown, ST.dims, b)), g = MESH.gather(dec);
    const win = g.refused ? null : reps[g.winner];
    return { refused: g.refused, topic: g.refused ? '' : nameOf(+g.topic.slice(1)), winner: g.winner, quote: win ? win.quote : '', id: win ? win.id : -1,
      nodes: reps.map((r, i) => ({ i, held: M.nodes[i].n, said: dec[i].intent, sure: dec[i].sure, topic: dec[i].topic, hex: hex(wire[i]), bytes: wire[i].length })), bytes: wire.reduce((s, b) => s + b.length, 0) };
  },
  async exportFile({ rung }) {
    const f = ST.files[rung]; if (!f) return { error: 'Build the mind first.' };
    return { bytes: f, name: `mind-${rung}.kmind` };
  },
  async loadFile({ bytes }) {
    const art = KBUNDLE.fromKmind(new Uint8Array(bytes));
    if (!art) return { error: 'That file is not a whole konomi-mesh mind: the wrong format, or a byte changed.' };
    const m = LADDER.thaw(art), store = LADDER.thawStore(art);
    if (!m || !store) return { error: 'That file did not thaw.' };
    const rid = art.rung;
    ST.topics = art.topics; ST.K = art.K; ST.backlog = art.items; ST.coord0 = ST.coord0 || FC_COORD.baseline(MIND.COORD.prior);
    ST.dims = PEER.vocab(ST.K); ST.words = (x) => ST.dims.map((d) => x[d.name]).join(' ');
    ST.grown = art.tongue ? { signs: art.tongue.signs, nests: art.tongue.nests } : PEER.grow(ST.dims, [PEER.msg('ask', 0, 0.5, 500), PEER.msg('answer', 0, 0.5, 500)]);
    ST.idTop = Math.max(...art.items.map((x) => x.id)); ST.reg = TEMPLATE.registry([LADDER.answerTemplate(ST.K, ST.idTop)]);
    ST.live = ST.live || {}; ST.live.loaded = { mind: m, store, rungId: rid, force: LADDER.RUNGS[rid] && !LADDER.RUNGS[rid].big ? 'tiny' : undefined };
    ST.built = true;
    return { rung: rid, notes: art.items.length, topics: art.topics.length, chars: art.mem.chars, bytes: bytes.byteLength || bytes.length };
  },
  async teach({ text, rung }) {
    // a new note: the memory reads it, the small node learns from it (the same on every rung)
    const L = ST.live[rung]; if (!L) return { error: 'Build the mind first.' };
    const before = MEMORY.probe(L.mind.mem, text, 'carried'), ft = MEMORY.probe(L.mind.mem, text, 'fresh');
    MEMORY.read(L.mind.mem, text);
    const after = MEMORY.probe(L.mind.mem, text, 'carried');
    return { before: before && before.bits, fresh: ft && ft.bits, after: after && after.bits };
  },
};
function summary() {
  const Q = ST.quality, laptop = ST.layers.laptop, rungs = {};
  for (const rid of ['laptop', 'phone', 'node']) {
    const l = ST.layers[rid], model = sum(l, KEYS), all = sum(l, ALL);
    rungs[rid] = { layers: l, model, all, file: l.file || null, mult: sum(laptop, KEYS) / model, multAll: sum(laptop, ALL) / all, quality: Q[rid], session: ST.sessions[rid] };
  }
  return { topics: ST.topics.map((t, i) => ({ name: t, count: ST.backlog.filter((x) => x.topic === i).length })), notes: ST.backlog.length, held: ST.held.length, read: ST.mind.readIds.length, readChars: ST.readChars, unread: ST.unread, quiz: ST.quiz.length, rungs, planner: Q.planner };
}
self.onmessage = async (e) => {
  const { id, cmd, args } = e.data;
  try { post({ id, ok: true, result: await handlers[cmd](args || {}) }); } catch (err) { post({ id, ok: false, error: String(err && err.message || err) }); }
};
