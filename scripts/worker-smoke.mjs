// worker-smoke.mjs — the page's worker, run in Node over the sample notes: the same kernels and the same message handlers the page runs in the tab,
// without a browser. It builds the mind, asks on every rung, runs the mesh, exports a file and loads it back.
//   node scripts/worker-smoke.mjs [notes.txt]
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { scopeAll, PORTABLE } from './make-page.mjs';

const read = (p) => readFileSync(p, 'utf8').split('\r\n').join('\n');
const portable = scopeAll(read).filter(([ns]) => PORTABLE.includes(ns)).map(([, c]) => c).join('\n\n');
const DATA = { model: JSON.parse(read('data/models/weave-text.json')), foreign: read('data/foreign.txt') };
const text = process.argv[2] ? read(process.argv[2]) : read('data/sample-notes.txt');
const msgs = [], progress = [];
// one realm, as in a browser's worker: the kernels check instanceof against the same Uint8Array that TextEncoder hands back
const ctx = globalThis;
ctx.self = ctx; ctx.postMessage = (m) => { if (m.progress) progress.push(m.progress); else msgs.push(m); };
ctx.__DATA = DATA;
vm.runInThisContext(`${portable}\nconst DATA = globalThis.__DATA;\n${read('page/worker.js')}`, { filename: 'worker' });
let id = 0;
const call = (cmd, args) => new Promise((res, rej) => {
  const my = ++id, t = setInterval(() => { const i = msgs.findIndex((m) => m.id === my); if (i >= 0) { clearInterval(t); const m = msgs.splice(i, 1)[0]; m.ok ? res(m.result) : rej(new Error(m.error)); } }, 20);
  ctx.onmessage({ data: { id: my, cmd, args } });
});
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const info = await call('build', { text });
if (info.error) { console.log(info); process.exit(1); }
log('built', info.notes, 'notes', info.topics.length, 'topics', 'read', info.readChars, 'chars', 'progress events', progress.length);
for (const r of ['laptop', 'phone', 'node']) { const R = info.rungs[r]; log(r, 'model bytes', R.model, 'x' + R.mult.toFixed(2), 'file', R.file, 'cues', R.quality.cues, 'refuses', R.quality.refuses, 'route', R.quality.route, 'gain', R.quality.gain); }
const q = text.split('\n').find((l) => l.length > 150).split(/\s+/).slice(2, 7).join(' ');
for (const r of ['laptop', 'phone', 'node']) { const a = await call('ask', { text: q, rung: r }); log('ask', r, a.refused ? 'REFUSED' : a.quote.slice(0, 60), a.bytes.json + ' B json', a.bytes.template + ' B template', a.bytes.tongue + ' B tongue'); }
const none = await call('ask', { text: 'quasar nebula pulsar galaxy', rung: 'node' }); log('refusal', none.refused, none.answer);
const m = await call('mesh', { N: 8 }); log('mesh', JSON.stringify({ nodes: m.nodes, agree: m.agree, right: m.right, tongue: m.tongueBytes, words: m.wordsBytes, nodeBytes: m.nodeBytes }));
const ma = await call('meshAsk', { N: 8, text: q }); log('meshAsk', ma.refused, ma.winner, ma.bytes, ma.nodes[0].hex);
const f = await call('exportFile', { rung: 'node' }); log('export', f.bytes.length, f.name);
const l = await call('loadFile', { bytes: f.bytes }); log('load', JSON.stringify(l));
const b = await call('ask', { text: q, rung: 'loaded' }); log('ask loaded', b.refused ? 'REFUSED' : b.quote.slice(0, 60), b.rung, b.bytes.json + ' B json', b.bytes.template + ' B template', b.bytes.tongue + ' B tongue'); if (!b.bytes.template) { console.log('the loaded rung wrote no answer record'); process.exit(1); }
const tch = await call('teach', { text: 'A heron stood on the old grey harbour wall at dawn.', rung: 'node' }); log('teach', JSON.stringify(tch));
console.log(JSON.stringify({ ok: true, net: ctx.net }));
process.exit(0);
