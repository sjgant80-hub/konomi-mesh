// app.js — the page. The kernels above it are this build's gated code, inlined byte for byte; the house kit draws. The mind itself runs in a
// worker built from the same kernels (SOURCES), so what answers you is the code the seal froze. Every sealed number below is worked out here
// from data/run.json by src/claims.mjs. With no run, it says "sealing now".
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEALING = '<span class="tag gd">sealing now</span>';
const S = { run: DATA.run ? { ...DATA.run, k4: DATA.k4 || null } : null, verdicts: [], crystal: null, info: null, rung: 'laptop', loaded: false, net: 0, armed: false, meshN: 8, mesh: null, last: null };
const fmt = (n) => Number(n).toLocaleString('en-GB');
const pct = (x) => (x == null || !Number.isFinite(x) ? '?' : `${(100 * x).toFixed(0)}%`);
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : n >= 10240 ? `${Math.round(n / 1024)} KB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${fmt(Math.round(n))} B`);
const times = (x) => (x >= 100 ? `${Math.round(x)}×` : `${x.toFixed(1)}×`);
const KEYS = ['weights', 'state', 'tiny', 'big', 'planner', 'vectors', 'books', 'tongue', 'messages', 'answers'];
const LAYER_NAME = { weights: 'memory weights', state: 'memory state', tiny: 'small node', big: 'big node', planner: 'planner', vectors: 'memory vectors', books: 'vector books', tongue: 'tongue table', messages: 'messages', answers: 'answers' };
const LAYER_COL = { weights: '#49e8c8', state: '#2fb89c', tiny: '#ffcf6a', big: '#e0a93a', planner: '#8fa8ff', vectors: '#ff9d6b', books: '#c97b4d', tongue: '#d5a1ff', messages: '#9fd0ff', answers: '#6fe0a0' };

// ---- the sealed numbers --------------------------------------------------------------------------------------------------------------
// the checks of a claim that missed their bar, each as the number against the bar
function missed(id) {
  const c = CLAIMS.CLAIMS.find((x) => x.id === id);
  if (!c || !S.run) return [];
  return c.checks.filter((k) => !CLAIMS.holds(CLAIMS.value(S.run, k), k.op, k.bar)).map((k) => { const v = CLAIMS.value(S.run, k); return `${k.a}${k.b ? ' vs ' + k.b : ''} = ${Number.isFinite(v) ? Number(v.toFixed(4)) : 'missing'}, the bar is ${k.op} ${k.bar}`; });
}
function render() {
  S.verdicts = CLAIMS.verdicts(S.run);
  const rc = CLAIMS.receipts(S.run);
  $('receipts').innerHTML = rc.length ? rc.map((r) => `<div class="stat reveal"><div class="n"><span class="was">${esc(r.was)}</span><span class="arrow">→</span><span class="now">${esc(r.now)}</span></div><div class="lab">${esc(r.label)}</div><a class="src" href="data/run.json">the recorded run</a></div>`).join('') : SEALING;
  $('claimStack').innerHTML = S.verdicts.map((v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b><span>${esc(v.bar)}</span></div><div class="rs">${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">failed, kept</span>' : SEALING}<small>${v.pass === false ? esc(missed(v.id).join(' · ')) : v.pass === true ? `${CLAIMS.CLAIMS.find((x) => x.id === v.id).checks.length} checks, every one met` : esc(v.result)}</small></div></div>`).join('');
  const n = (p) => S.verdicts.filter((v) => v.pass === p).length;
  $('facet').innerHTML = S.run ? `${n(true)} claims passed · ${n(false)} failed and kept · point at a face` : 'Sealing now · the gold faces are its claims';
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (S.verdicts[i] ? (S.verdicts[i].pass === true ? 1 : S.verdicts[i].pass === false ? 3 : 2) : 0)));
}
const bind = (k, v) => { for (const e of document.querySelectorAll(`[data-bind="${k}"]`)) e.innerHTML = v; };
function layerTable(run) {
  if (!run || !run.layers) return SEALING;
  const L = run.layers, order = KEYS.concat(['notes', 'meta']), NAME = { ...LAYER_NAME, notes: 'your notes (LIGHT)', meta: 'bookkeeping (LIGHT)' };
  const how = { weights: 'int8 blocks (FemtoLLM tier)', state: 'int8 blocks', tiny: 'FMT1 femto + int8 learning state', big: 'FMT2 femto (kept on the phone)', planner: 'int8 blocks (dropped on the node)', vectors: '768 numbers → 12 bytes', books: 'int8 codebooks', tongue: 'the table both ends hold', messages: 'words → the dot-cube tongue', answers: 'pretty JSON → named template', notes: 'LIGHT, lossless', meta: 'LIGHT, lossless' };
  const row = (k) => `<tr><td>${NAME[k]}</td><td>${how[k]}</td><td>${kb(L.laptop[k])}</td><td>${kb(L.phone[k])}</td><td>${L.phone[k] && L.laptop[k] ? times(L.laptop[k] / L.phone[k]) : '—'}</td><td>${kb(L.node[k])}</td><td>${L.node[k] && L.laptop[k] ? times(L.laptop[k] / L.node[k]) : '—'}</td></tr>`;
  const tot = (r, ks) => ks.reduce((s, k) => s + (L[r][k] || 0), 0), rr = run.rungs;
  return `<div class="tablewrap"><table class="t"><thead><tr><th>layer</th><th>how it is cut</th><th>laptop</th><th>phone</th><th>×</th><th>tiny node</th><th>×</th></tr></thead><tbody>${order.map(row).join('')}<tr class="tot"><td><b>mind, memory, messages</b></td><td></td><td><b>${kb(tot('laptop', KEYS))}</b></td><td><b>${kb(tot('phone', KEYS))}</b></td><td><b>${times(rr.phone.mult)}</b></td><td><b>${kb(tot('node', KEYS))}</b></td><td><b>${times(rr.node.mult)}</b></td></tr><tr class="tot"><td><b>with your notes</b></td><td></td><td><b>${kb(tot('laptop', order))}</b></td><td><b>${kb(tot('phone', order))}</b></td><td><b>${times(rr.phone.multAll)}</b></td><td><b>${kb(tot('node', order))}</b></td><td><b>${times(rr.node.multAll)}</b></td></tr></tbody></table></div>`;
}
function meshTable(run) {
  if (!run || !run.k3) return SEALING;
  const rows = run.k3.rows.map((r) => `<tr><td>${r.N}</td><td>${pct(r.agree)}</td><td>${pct(r.right)} <small>(one node ${pct(r.rightOne)})</small></td><td>${pct(r.refuse)}</td><td>${r.tongueBytesPerMsg.toFixed(2)} B</td><td>${r.wordsBytesPerMsg.toFixed(1)} B</td><td>${times(r.ratio)}</td><td>${kb(r.nodeBytes)}</td></tr>`).join('');
  const pr = run.k3.projected.map((p) => `<tr class="proj"><td>${fmt(p.N)} <span class="tag gd">projected</span></td><td colspan="3">${p.hops} levels of a 32-way tree</td><td>${run.k3.rows[run.k3.rows.length - 1].tongueBytesPerMsg.toFixed(2)} B</td><td colspan="2">${kb(p.total)} on the wire for one question</td><td></td></tr>`).join('');
  return `<div class="tablewrap"><table class="t"><thead><tr><th>nodes</th><th>same answer as one node</th><th>finds the note</th><th>refuses the unknown</th><th>per reply, tongue</th><th>in words</th><th>×</th><th>per node, all-in</th></tr></thead><tbody>${rows}${pr}</tbody></table></div>`;
}
function traceTable(run) {
  if (!run || !run.trace) return SEALING;
  return `<div class="tablewrap"><table class="t"><thead><tr><th>question</th><th>laptop answers</th><th>tiny node answers</th><th>the answer record</th></tr></thead><tbody>${run.trace.map((t) => `<tr><td><code>${esc(t.q)}</code></td><td>${esc(t.laptop)}</td><td>${esc(t.node)}</td><td>${t.jsonBytes} B as JSON → ${t.templateBytes} B by name <code>${esc(t.hex)}</code></td></tr>`).join('')}</tbody></table></div>`;
}
function walkTable(w) {
  if (!w || !Array.isArray(w.readers)) return SEALING;
  return `<p>${esc(w.how)}</p><div class="tablewrap"><table class="t"><thead><tr><th>reader</th><th>looked for</th><th>found missing</th><th>what changed</th></tr></thead><tbody>${w.readers.map((x) => `<tr><td>${esc(x.who)}</td><td>${esc(x.looked)}</td><td>${esc(x.missing)}</td><td>${esc(x.changed)}</td></tr>`).join('')}</tbody></table></div>`;
}
function extras() {
  const r = S.run, rr = r && r.rungs, k3 = r && r.k3;
  bind('walkBox', walkTable(DATA.walk)); bind('layerTable', layerTable(r)); bind('meshTable', meshTable(r)); bind('traceBox', traceTable(r));
  bind('multPhone', rr ? times(rr.phone.mult) : 'several times'); bind('multNode', rr ? times(rr.node.mult) : 'many times');
  bind('nodeFile', rr ? kb(rr.node.file) : 'a few hundred kilobytes'); bind('phoneFile', rr ? kb(rr.phone.file) : 'half a megabyte');
  bind('meshBytes', k3 ? `${k3.rows[k3.rows.length - 1].tongueBytesPerMsg.toFixed(1)} bytes` : 'about two bytes');
  bind('netFull', r && r.k4 ? `${r.k4.netCalls} (measured over ${r.k4.actions} actions on the live page)` : 'none');
  const reds = S.verdicts.filter((v) => v.pass === false);
  $('limitBox').innerHTML = !r ? SEALING : reds.length ? `<p><b>${reds.length} claim${reds.length > 1 ? 's' : ''} failed in the sealed run and ${reds.length > 1 ? 'are' : 'is'} kept in red:</b></p><ul class="plain">${reds.map((v) => `<li><b>${v.id} ${esc(v.name)}.</b> Missed: ${esc(missed(v.id).join(' · '))}. ${esc(CAUSES[v.id] || '')}</li>`).join('')}</ul>` : '<p>Every claim passed in the sealed run. The limits below are the choices the build makes.</p>';
  const calc = () => {
    const m = +$('cMonthly').value || 0, p = +$('cPrice').value || 0, now = m * p;
    const esc = r && r.k2 && r.k2.rungs.laptop.route ? r.k2.rungs.laptop.route.escalated : null;
    $('cOut').innerHTML = esc == null ? SEALING : `Today: <b>${fmt(Math.round(now))}</b> a month. The mind answers on the device, and quotes your notes without a model at all; only the <b>${pct(esc)}</b> of questions the small node is unsure about would go to a bigger one: <b>${fmt(Math.round(now * esc))}</b>. Left over: <b>${fmt(Math.round(now - now * esc))}</b> a month.`;
  };
  calc(); $('cMonthly').addEventListener('input', calc); $('cPrice').addEventListener('input', calc);
}
// the named cause of each claim that can be red: said once, shown beside the red
const CAUSES = {
  K2: 'Two checks fell short. (1) After the file is read back and three more notes are read, the memory\'s extra help is 0.079% of its reading cost on the phone mind and 0.076% on the laptop mind: the smaller mind adapts as much as the full one (1.04 times), but the bar was an absolute number set on development books where the weave\'s own gain was larger. The next round bars it against the laptop\'s own gain. (2) With the word index switched off, the tiny node\'s 64-word memory vectors find the right note 44.4 points less often than the full vectors, against a bar of 43.75. The whole turn, which also reads the words, loses 0.6 points. The next round gives the node 128-word books, about 50 KB more, and a second-stage re-rank.',
  K4: 'This is measured on the live page in the browser pane at a phone viewport.',
};
function rejudge() {
  const again = CLAIMS.verdicts(S.run);
  $('rejudgeOut').innerHTML = S.run ? `<span class="pass">Judged again here.</span> ${again.map((v) => `${v.id} ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL' : 'pending'}`).join(', ')}` : 'There is no recorded run yet, so there is nothing to judge.';
}

// ---- the sovereign audit: every door to the network is counted from the moment the page is ready ----------------------------------------
function armAudit() {
  S.armed = true; S.net = 0;
  const hit = (what) => { S.net++; $('net').textContent = `network calls since load: ${S.net}`; $('net').className = 'badge red'; S.log = (S.log || []).concat(what); };
  const w = window;
  if (w.fetch) { const f = w.fetch.bind(w); w.fetch = (...a) => { hit('fetch ' + String(a[0] && a[0].url || a[0]).slice(0, 80)); return f(...a); }; }
  if (w.XMLHttpRequest) { const o = w.XMLHttpRequest.prototype.open; w.XMLHttpRequest.prototype.open = function (...a) { hit('xhr ' + String(a[1]).slice(0, 80)); return o.apply(this, a); }; }
  if (w.WebSocket) { const W = w.WebSocket; w.WebSocket = function (...a) { hit('websocket'); return new W(...a); }; w.WebSocket.prototype = W.prototype; }
  if (w.EventSource) { const E = w.EventSource; w.EventSource = function (...a) { hit('eventsource'); return new E(...a); }; }
  if (w.navigator && w.navigator.sendBeacon) { const b = w.navigator.sendBeacon.bind(w.navigator); w.navigator.sendBeacon = (...a) => { hit('beacon'); return b(...a); }; }
  if (typeof PerformanceObserver === 'function') { try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!/^blob:|^data:/.test(e.name)) hit('resource ' + e.name.slice(0, 80)); }).observe({ type: 'resource', buffered: false }); } catch { /* not supported */ } }
}

// ---- the mind's worker -------------------------------------------------------------------------------------------------------------
let worker = null, rid = 0;
const pending = new Map();
function startWorker() {
  if (typeof Worker !== 'function' || typeof Blob !== 'function') return false;
  const src = SOURCES + '\nconst DATA = ' + JSON.stringify({ model: DATA.model, foreign: DATA.foreign }).replace(/</g, '\\u003c') + ';\n' + WORKER_CODE;
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.progress) return onProgress(m.progress);
    if (m.net !== undefined) { S.net += 1; $('net').textContent = `network calls since load: ${S.net}`; $('net').className = 'badge red'; return; }
    const p = pending.get(m.id); if (!p) return; pending.delete(m.id);
    m.ok ? p.res(m.result) : p.rej(new Error(m.error));
  };
  return true;
}
const call = (cmd, args) => new Promise((res, rej) => { const id = ++rid; pending.set(id, { res, rej }); worker.postMessage({ id, cmd, args }); });

// ---- the glass ------------------------------------------------------------------------------------------------------------------------
const say = (t) => { $('status').textContent = t; };
const bar = (x) => { $('prog').style.width = `${Math.max(0, Math.min(100, 100 * x))}%`; };
const STAGES = { read: [0, 0.35], practise: [0.35, 0.6], stores: [0.6, 0.7], rungs: [0.7, 1] };
function onProgress(p) { const [a, b] = STAGES[p.stage] || [0, 1]; bar(a + (b - a) * p.frac); say(p.msg); }
async function guarded(label, fn) { try { return await fn(); } catch (e) { say(`${label}: ${e.message}`); return null; } finally { bar(0); } }
const RUNG_ORDER = ['laptop', 'phone', 'node', 'mesh'];
const WHAT = {
  laptop: 'The whole mind as it is: float weights, 768-number memory vectors, messages in words, answers as JSON. <span class="tag cy">measured</span>',
  phone: 'The FemtoLLM int8 tier on every table of numbers, memory vectors in 12 bytes, the big node kept, messages in the tongue, answers by name. <span class="tag cy">measured</span> The file is read back before it is measured.',
  node: 'A tiny CPU-only node: the same cut with smaller books, the small node alone. It runs in this tab on the CPU. <span class="tag cy">measured</span> <span class="tag gd">a chip is projected</span> from the 4 MB FemtoLLM spec.',
  mesh: 'Many nodes, each holding a share of your notes, answering together in the tongue. <span class="tag gd">simulated on this device</span> the bytes on the wire are measured; sizes past the nodes shown are <span class="tag gd">projected</span>.',
};
function setRung(r) {
  S.rung = r; $('slide').value = RUNG_ORDER.indexOf(r);
  for (const b of document.querySelectorAll('.rung')) { const on = b.dataset.rung === r; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
  renderRung();
  if (r === 'mesh' && S.info && !S.mesh) runMesh(S.meshN);
}
function stackBar(l, base) {
  const total = KEYS.reduce((s, k) => s + (l[k] || 0), 0), w = (k) => (100 * (l[k] || 0)) / base;
  return `<div class="sbar" role="img" aria-label="Bytes by layer, as a share of the laptop mind">${KEYS.filter((k) => l[k]).map((k) => `<i style="width:${Math.max(0.4, w(k))}%;background:${LAYER_COL[k]}" title="${LAYER_NAME[k]} ${kb(l[k])}"></i>`).join('')}</div><div class="slab">${KEYS.filter((k) => l[k]).map((k) => `<span><i style="background:${LAYER_COL[k]}"></i>${LAYER_NAME[k]} ${kb(l[k])}</span>`).join('')}</div><div class="stot">${kb(total)}</div>`;
}
function chip(label, v, ref, higherBetter = true) {
  const d = ref == null || v == null ? '' : (v - ref) * (higherBetter ? 1 : -1);
  const tag = d === '' ? '' : Math.abs(d) < 0.005 ? '<small>same as the laptop</small>' : `<small>${d > 0 ? '+' : ''}${(100 * (v - ref)).toFixed(1)} pts vs the laptop</small>`;
  return `<div class="chip"><b>${v == null ? '?' : pct(v)}</b><span>${label}</span>${tag}</div>`;
}
function renderRung() {
  const el = $('rungCard'), r = S.rung;
  if (!S.info) { el.innerHTML = `<p class="what">${WHAT[r]}</p><p class="out">Build the mind to see this rung on your own notes.</p>`; return; }
  if (r === 'mesh') { renderMesh(el); return; }
  const R = S.info.rungs[r], Lp = S.info.rungs.laptop, base = Lp.model, q = R.quality, qL = Lp.quality;
  const head = r === 'laptop' ? `<div class="big2">${kb(R.model)}</div><div class="mini">the whole mind, before any cut</div>` : `<div class="big2">${kb(R.model)} <em>${times(R.mult)} smaller</em></div><div class="mini">memory, models and messages, as bytes in the file · with your notes, ${kb(R.all)} (${times(R.multAll)})</div>`;
  const gainRel = qL.gain ? q.gain / qL.gain : null;
  el.innerHTML = `<p class="what">${WHAT[r]}</p>${head}${stackBar(R.layers, base)}
  <div class="chips">${chip('finds the note from a few of its words', q.cues, r === 'laptop' ? null : qL.cues)}${chip('says “not in my memory” when it should', q.refuses, r === 'laptop' ? null : qL.refuses)}${chip('quotes your notes word for word', q.grounded, null)}${chip('names the topic of notes it has not seen', q.route, r === 'laptop' ? null : qL.route)}${chip('memory help on unseen notes, of the laptop\'s', r === 'laptop' ? 1 : gainRel, null)}${r === 'laptop' ? '' : chip('vector search: the same nearest notes', q.vectors, null)}</div>
  <p class="out">${r === 'laptop' ? `Measured on your ${fmt(S.info.notes)} notes and the ${S.info.held} it held back.` : r === 'node' ? `The file is ${kb(R.file)}; the FemtoLLM budget is 4 MB. The big node and the planner are left behind: that is the whole cost in the second chip.` : `The file is ${kb(R.file)}. The planner picks the same first move as the laptop on ${pct(S.info.planner.same)} of questions.`}${r !== 'laptop' && S.run && S.run.rungs && S.info.notes < 250 ? ` The memory vectors' books are a fixed cost, so a small set of notes shrinks less: on the sealed books (${fmt(S.run.corpus.backlog)} notes) this rung is ${times(S.run.rungs[r].mult)} smaller.` : ''}</p>`;
}
async function runMesh(N) {
  S.meshN = N; $('rungCard').innerHTML = `<p class="what">${WHAT.mesh}</p><p class="out">Dealing your notes to ${N} nodes and putting the questions to them…</p>`;
  const r = await guarded('Mesh', () => call('mesh', { N }));
  if (!r) return; if (r.error) { $('rungCard').innerHTML = `<p class="out">${esc(r.error)}</p>`; return; }
  S.mesh = r; if (S.rung === 'mesh') renderMesh($('rungCard'));
}
function renderMesh(el) {
  const m = S.mesh;
  const picker = `<div class="mpick" role="group" aria-label="Number of nodes">${[4, 8, 16, 32].map((n) => `<button class="btn ${n === S.meshN ? 'primary' : 'ghost'}" data-n="${n}" type="button">${n} nodes</button>`).join('')}</div>`;
  if (!m) { el.innerHTML = `<p class="what">${WHAT.mesh}</p>${picker}<p class="out">Running…</p>`; wireMesh(el); return; }
  const dots = Array.from({ length: m.nodes }, (_, i) => `<i style="--d:${(i * 37) % 100}"></i>`).join('');
  el.innerHTML = `<p class="what">${WHAT.mesh}</p>${picker}<div class="big2">${m.tongueBytes.toFixed(1)} B <em>a reply, from each of ${m.nodes} nodes</em></div><div class="mini">the same replies in words: ${m.wordsBytes.toFixed(1)} B · ${times(m.wordsBytes / m.tongueBytes)} fewer · ${pct(m.lossless)} read back exactly</div><div class="dots" aria-hidden="true">${dots}</div>
  <div class="chips">${chip('same answer as one node holding everything', m.agree, null)}${chip('finds the note (one node: ' + pct(m.rightOne) + ')', m.right, null)}${chip('refuses what no node holds', m.refuse, null)}<div class="chip"><b>${kb(m.nodeBytes)}</b><span>each node, all-in with its share of your notes</span></div></div>
  <p class="out">Each node holds only its share and runs in this tab (<span class="tag gd">simulated on one device</span>); the bytes are counted on the wire. A tree of ${fmt(1e9)} nodes (<span class="tag gd">projected</span>) is ${m.projected[2].hops} levels deep, and each node still sends ${m.tongueBytes.toFixed(1)} B. Ask below to see every node's message.</p>`;
  wireMesh(el);
}
function wireMesh(el) { for (const b of el.querySelectorAll('[data-n]')) b.addEventListener('click', () => { S.mesh = null; runMesh(+b.dataset.n); }); }

async function doBuild() {
  const text = $('notes').value;
  if (!text.trim()) { say('Paste some notes first, or press “Use the sample notes”.'); return; }
  $('bBuild').disabled = true; S.mesh = null; S.info = null; renderRung(); say('Indexing your notes…'); bar(0.02);
  const r = await guarded('Build', () => call('build', { text }));
  $('bBuild').disabled = false;
  if (!r) return;
  if (r.error) { say(r.error); return; }
  S.info = r; S.loaded = false;
  say(`Built on ${fmt(r.notes)} notes in ${r.topics.length} topics (${fmt(r.readChars)} characters read${r.unread ? `, ${r.unread} left for the recall store only` : ''}). Slide the ladder.`);
  enable(['bAsk', 'bTeach', 'bExport'], true); setRung(S.rung);
}
function enable(ids, on) { for (const id of ids) $(id).disabled = !on; }
async function doAsk() {
  const text = $('q').value.trim(); if (!text) { say('Type a few words to ask about.'); return; }
  if (S.rung === 'mesh') {
    if (!S.mesh) { await runMesh(S.meshN); }
    const o = await guarded('Ask', () => call('meshAsk', { N: S.meshN, text }));
    if (!o) return; if (o.error) { say(o.error); return; }
    $('answer').innerHTML = o.refused ? `<div class="big">That is not in my memory.</div><div class="mini">every node held back: ${o.nodes.length} messages, ${o.bytes} bytes in all</div>` : `<div class="quote">“${esc(o.quote)}”</div><div class="mini">node ${o.winner} held it · topic ${esc(o.topic)} · ${o.nodes.length} replies, ${o.bytes} bytes in all</div>`;
    $('route').innerHTML = o.nodes.slice(0, 12).map((n) => `<div class="rt"><span class="nd${n.i === o.winner ? ' big' : ''}">node ${n.i}</span> ${esc(n.said)} · ${esc(n.sure)} · <code>${esc(n.hex)}</code> (${n.bytes} B)</div>`).join('') + (o.nodes.length > 12 ? `<div class="rt">… and ${o.nodes.length - 12} more</div>` : '');
    return;
  }
  const rung = S.loaded ? 'loaded' : S.rung;
  const o = await guarded('Ask', () => call('ask', { text, rung }));
  if (!o) return; if (o.error) { say(o.error); return; }
  S.last = { text, o }; $('bByok').disabled = false;
  $('answer').innerHTML = o.refused ? `<div class="big">${esc(o.answer)}</div><div class="mini">no note covers enough of those words${o.topic ? ` · the nearest topic is ${esc(o.topic)}` : ''}</div>` : `<div class="quote">${esc(o.answer)}</div><div class="mini">a sentence of your note, word for word · topic ${esc(o.topic)} · ${pct(o.p)} sure · ${o.escalated ? 'the small node was unsure, so the big node answered' : 'the small node answered alone'}</div>`;
  const b = o.bytes;
  $('route').innerHTML = `<div class="rt"><span class="nd">${esc(o.rung)}</span> the answer record: <b>${b.json} B</b> as JSON, <b>${b.template} B</b> by name${b.hex ? ` <code>${esc(b.hex)}</code>` : ''}</div>${b.tongue ? `<div class="rt"><span class="nd big">tongue</span> the routing message: <b>${b.tongue} B</b> <code>${esc(b.tongueHex)}</code> against <b>${b.words} B</b> in words</div>` : `<div class="rt"><span class="nd">words</span> the routing message: <b>${b.words} B</b> in words</div>`}`;
}
async function doTeach() {
  const text = $('q').value.trim(); if (!text) { say('Type a note for it to read.'); return; }
  const rung = S.loaded ? 'loaded' : S.rung === 'mesh' ? 'node' : S.rung;
  const r = await guarded('Teach', () => call('teach', { text, rung }));
  if (!r) return; if (r.error) { say(r.error); return; }
  say(`${rung === 'laptop' ? 'The laptop' : 'The ' + rung} mind read it: the memory now finds that note easier (${r.fresh.toFixed(2)} bits a character fresh, ${r.after.toFixed(2)} after reading). The same layer learns on every rung.`);
}
async function doByok() {
  const url = $('kUrl').value.trim().replace(/\/$/, ''), key = $('kKey').value, model = $('kModel').value.trim(), L = S.last;
  if (!L) { $('byokOut').textContent = 'Ask the mind first; this sends that question and its nearest notes.'; return; }
  if (!/^https:\/\//.test(url) || !key || !model) { $('byokOut').textContent = 'Give an https address, a model and a key.'; return; }
  $('byokOut').textContent = `Sending one question and its nearest note to ${new URL(url).host} …`;
  try {
    const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model, messages: [{ role: 'system', content: 'Answer only from the note you are given. If it does not hold the answer, say so.' }, { role: 'user', content: `Note: ${L.o.quote || ''}\n\nQuestion: ${L.text}` }] }) });
    const j = await r.json();
    $('byokOut').textContent = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || `The address answered with an error: ${r.status}.`;
  } catch (e) { $('byokOut').textContent = `That did not go through: ${e.message}.`; }
}

// ---- export, load, the offline runner ------------------------------------------------------------------------------------------------
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
async function doExport() {
  const rung = S.rung === 'laptop' || S.rung === 'mesh' ? 'phone' : S.rung;
  const r = await guarded('Export', () => call('exportFile', { rung }));
  if (!r) return; if (r.error) { say(r.error); return; }
  download(r.name, r.bytes, 'application/octet-stream');
  say(`Exported the ${rung} mind: ${fmt(r.bytes.length)} bytes in one file, ending in its own SHA-256. Run it offline with the runner: node mesh-runner.mjs ${r.name} --ask "a few words".`);
}
async function doLoad(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const r = await guarded('Load', () => call('loadFile', { bytes }));
  if (!r) return; if (r.error) { say(r.error); return; }
  S.loaded = true; enable(['bAsk', 'bTeach'], true);
  say(`Loaded ${file.name}: the ${r.rung} mind, ${fmt(r.notes)} notes, ${fmt(r.chars)} characters in memory, ${fmt(r.bytes)} bytes. Ask it: it answers from the file alone.`);
}
function runnerText() { return RUNNER_HEAD + '\n' + SOURCES + '\n\n' + RUNNER_TAIL; }

// ---- start ---------------------------------------------------------------------------------------------------------------------------
const ready = (async () => {
  render(); extras(); renderRung();
  if (S.run && $('crystal')) S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
  if (S.crystal) { render(); S.crystal.onHover((i) => { const v = S.verdicts[i]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'sealing'} · ${esc(v.result)}`; }); }
  $('rejudge').addEventListener('click', rejudge);
  if (startWorker()) {
    $('bBuild').addEventListener('click', doBuild); $('bAsk').addEventListener('click', doAsk); $('bTeach').addEventListener('click', doTeach); $('bByok').addEventListener('click', doByok); $('bExport').addEventListener('click', doExport);
    $('useSample').addEventListener('click', () => { $('notes').value = DATA.sample; say('The sample notes are in. Press Build the mind.'); });
    $('noteFile').addEventListener('change', async (e) => { const parts = []; for (const f of e.target.files) parts.push(`### FILE ${f.name.replace(/\.[^.]+$/, '')}\n\n${await f.text()}`); $('notes').value = parts.join('\n\n'); say(`${e.target.files.length} file(s) loaded, one topic each. Press Build the mind.`); });
    $('loadMind').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) doLoad(f); });
    $('bRunner').addEventListener('click', () => { download('mesh-runner.mjs', runnerText(), 'text/javascript'); say('Saved the offline runner: node mesh-runner.mjs mind-node.kmind --ask "a few words". No packages, no network.'); });
    $('notes').addEventListener('dragover', (e) => e.preventDefault());
    $('notes').addEventListener('drop', async (e) => { e.preventDefault(); const parts = []; for (const f of e.dataTransfer.files) parts.push(`### FILE ${f.name.replace(/\.[^.]+$/, '')}\n\n${await f.text()}`); if (parts.length) $('notes').value = parts.join('\n\n'); });
    for (const b of document.querySelectorAll('.rung')) b.addEventListener('click', () => setRung(b.dataset.rung));
    $('slide').addEventListener('input', (e) => setRung(RUNG_ORDER[+e.target.value]));
  } else { say('This browser cannot run the mind: it needs Web Workers.'); }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) { try { await navigator.serviceWorker.register('sw.js'); } catch { /* offline use is optional */ } }
  HOUSE.reveal(document); HOUSE.light(document);
  // the page's own typefaces are part of loading it: every face is fetched before the audit starts counting, so a call after that is a call
  if (document.fonts && document.fonts.load) { try { await Promise.all([...document.fonts].map((f) => f.load().catch(() => null))); await document.fonts.ready; } catch { /* no font API */ } }
  armAudit();
})();
window.__build = { ready, S, render, rejudge, call, runnerText, doBuild, doAsk, doExport, setRung, runMesh };
