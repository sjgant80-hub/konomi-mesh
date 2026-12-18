// A small mind for the tests: three topics, eight short notes each, read once. Built once, kept beside the tests as the weave's own exact bundle
// (test/.fixture-mind.json, not committed) so that the next test process loads it instead of reading again.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { parseCorpus } from '../src/text.mjs';
import * as M from '../src/mind.mjs';
import { toBundle, fromBundle } from '../src/bundle.mjs';
import TTT from '../vendor/organs/live-weights/ttt.mjs';

const TOPICS = {
  Sea: ['coral', 'reef', 'tide', 'harbor', 'salmon', 'lantern', 'anchor', 'current'],
  Hill: ['granite', 'meadow', 'shepherd', 'glacier', 'boulder', 'ridge', 'pasture', 'summit'],
  Town: ['market', 'chimney', 'bakery', 'council', 'cobbler', 'tavern', 'ledger', 'curfew'],
};
export const TEXT = Object.entries(TOPICS).map(([t, ws]) => `### FILE ${t}\n\n` + ws.map((w, i) => `The ${w} was seen again at dawn, and the ${ws[(i + 1) % 8]} followed it past the ${ws[(i + 3) % 8]}. Nobody spoke of the ${w} afterwards.`).join('\n\n')).join('\n\n');
export const model = () => TTT.fromJSON(JSON.parse(readFileSync(new URL('../data/models/weave-text.json', import.meta.url), 'utf8')));
const CACHE = new URL('./.fixture-mind.json', import.meta.url);
let cached = null;
export function mind() {
  if (cached) return cached;
  const { topics, items } = parseCorpus(TEXT);
  items.forEach((it) => { it.source = topics[it.topic]; });
  let m = null;
  if (existsSync(CACHE)) { try { const r = fromBundle(JSON.parse(readFileSync(CACHE, 'utf8'))); m = r && r.mind; } catch { m = null; } }
  if (m) { m.items.forEach((it) => { it.source = topics[it.topic]; }); return (cached = { mind: m, items: m.items, topics }); }
  m = M.newMind({ model: model(), topics, items, seed: 1 });
  M.readAll(m);
  try { const tmp = new URL(`./.fixture-mind.${process.pid}.tmp`, import.meta.url); writeFileSync(tmp, JSON.stringify(toBundle(m, {}))); renameSync(tmp, CACHE); } catch { /* the cache is a convenience */ }
  return (cached = { mind: m, items, topics });
}
