// the command line of the offline runner (everything above it is the kernels, inlined)
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2), flag = (k) => args.includes(k), val = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const file = args.find((x) => !x.startsWith('--') && x !== val('--ask') && x !== val('--teach'));
if (!file) { console.error('usage: node mesh-runner.mjs mind.kmind [--ask "a few words"] [--teach "a new note"] [--info] [--json]'); process.exit(2); }
const art = KBUNDLE.fromKmind(new Uint8Array(readFileSync(file)));
if (!art) { console.error('that file is not a whole konomi-mesh mind (wrong format, or a byte changed)'); process.exit(1); }
const mind = LADDER.thaw(art), store = LADDER.thawStore(art), J = flag('--json'), say = (o, human) => console.log(J ? JSON.stringify(o) : human);
const R = LADDER.RUNGS[art.rung], force = R && !R.big ? 'tiny' : undefined, name = (t) => String(art.topics[t] || '').replace(/\s*\(.*$/, '');
if (flag('--info')) {
  const L = KBUNDLE.layerSizes(new Uint8Array(readFileSync(file)));
  say({ rung: art.rung, notes: art.items.length, topics: art.topics, chars: art.mem.chars, layers: L }, `${art.rung} mind · ${art.items.length} notes · ${art.topics.length} topics · ${art.mem.chars} characters in memory\n` + Object.entries(L).map(([k, v]) => `  ${k.padEnd(8)} ${v} bytes`).join('\n'));
}
if (val('--teach')) {
  const r = MEMORY.read(mind.mem, val('--teach'));
  say({ bits: r && r.bits }, r ? `read the note into the memory (${r.bits.toFixed(3)} bits per character)` : 'nothing to read');
}
if (val('--ask')) {
  const q = val('--ask'), rec = STORE.ask(store, q), o = MIND.ask(mind, q, force ? { force } : {});
  say({ refused: rec.refused, answer: rec.answer, quote: rec.quote, source: rec.source, topic: o ? name(o.topic) : null, p: o ? o.p : null, escalated: o ? o.escalated : null },
    `${rec.answer}${o ? `\n  topic ${name(o.topic)} · ${(100 * o.p).toFixed(0)}% sure · ${o.escalated ? 'the big node answered' : 'the small node answered'}` : ''}`);
}
