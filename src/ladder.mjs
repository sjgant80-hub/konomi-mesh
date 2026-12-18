// ladder.mjs — the device ladder: the same mind, one rung smaller each time.
//   laptop   the whole weave as it is: float weights, float memory vectors, messages in words
//   phone    the FemtoLLM int8 tier on every table of numbers, the memory vectors in 12 bytes (books of 256), the messages in the tongue, the answers by name
//   node     a tiny CPU-only node: the same cut, books of 64, the small node alone (no big node, no planner)
//   mesh     see mesh.mjs: many such nodes, each holding a share of the notes, talking in the tongue
// descend(full, rungId, opts) → an artifact: every layer of the mind as the bytes it takes on that rung. thaw(art) → the weave's own mind, built from those
// bytes and nothing else, so the compressed mind can be asked, can read a new note and learn from it, exactly as the full one can.
// Pure and total: a bad input yields null, never an exception.
import { newMind } from './mind.mjs';
import { newMemory } from './memory.mjs';
import { tinyModel, D as TD } from './tiny.mjs';
import { newWorld } from './plan.mjs';
import { squeezeState, restoreState, squeezeParams, restoreParams, quant8, dequant8, bytes8, rawBytes, stateBytes, paramBytes } from './squeeze.mjs';
import { storeFromCodes, squeezeBooks, restoreBooks, footprint } from './store.mjs';
import { unpack as funpack } from '../vendor/organs/femto-cube/femto.mjs';
import { sureOf, costOf } from './peer.mjs';
import { template, encode as tEncode, plainBytes } from './template.mjs';

export const RUNGS = {
  laptop: { id: 'laptop', title: 'Laptop', k: 0, big: true, world: true, i8: false, tongue: false },
  phone: { id: 'phone', title: 'Phone', k: 256, big: true, world: true, i8: true, tongue: true },
  node: { id: 'node', title: 'Tiny CPU node', k: 64, big: false, world: false, i8: true, tongue: true },
};
export const ORDER = ['laptop', 'phone', 'node'];
const SURE = ['unsure', 'maybe', 'likely', 'certain'], COST = ['tiny', 'small', 'large', 'huge'];

/** answerTemplate(K, nNotes) → the template an answer record travels in */
export function answerTemplate(K, nNotes) {
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, nNotes + 1))));
  return template('answer', [
    { k: 'rung', t: 'enum', v: ['laptop', 'phone', 'node', 'mesh'] }, { k: 'topic', t: 'uint', bits: Math.max(1, Math.ceil(Math.log2(Math.max(2, K)))) },
    { k: 'sure', t: 'enum', v: SURE }, { k: 'escalated', t: 'flag' }, { k: 'refused', t: 'flag' },
    { k: 'note', t: 'uint', bits }, { k: 'coverage', t: 'uint', bits: 7 }, { k: 'cost', t: 'enum', v: COST },
  ]);
}
/** record(rung, route, rec, nNotes) → the answer record the mind hands out for one question: the routed topic and how sure, and the recall (note, coverage, refused) */
export function record(rung, route, rec, nNotes) {
  const p = route ? route.p : 0;
  return {
    rung, topic: route ? route.topic : 0, sure: sureOf(p), escalated: !!(route && route.escalated), refused: !!(rec && rec.refused),
    note: rec && !rec.refused && rec.id <= nNotes ? Math.max(0, rec.id) : 0, coverage: rec ? Math.min(127, Math.round(rec.coverage * 100)) : 0,
    cost: costOf(route && route.ops ? route.ops.tiny + (route.escalated ? route.ops.big : 0) : 0),
  };
}

const sumBytes = (l) => Object.values(l).reduce((a, x) => a + x, 0);
/** the layers, in the order the page shows them */
export const LAYERS = ['weights', 'state', 'tiny', 'big', 'planner', 'vectors', 'books', 'tongue', 'notes', 'meta', 'messages', 'answers'];

/** layersFull(mind, store, session) → the bytes of each layer of the mind as it is (floats, words, pretty JSON), the same layers the compressed file's sections are */
export function layersFull(mind, store, session) {
  const w = paramBytes(mind.mem.model.P), s = stateBytes(mind.mem.snap), K = mind.tiny.K;
  const world = mind.world ? mind.world.pred.layers.reduce((a, L) => a + rawBytes(L.W.length + L.b.length, 4), 0) : 0;
  const f = footprint(store);
  return { weights: w.raw, state: s.raw, tiny: rawBytes(K * TD * 2 + K * 2, 8), big: mind.big ? mind.big.bytes.length : 0, planner: world, vectors: f.vectors, books: f.books,
    tongue: 0, notes: f.words, meta: new TextEncoder().encode(JSON.stringify({ topics: mind.topics, items: mind.items.map((it) => [it.id, it.topic]), readIds: mind.readIds, coord: mind.coord })).length,
    messages: session.wordsBytes, answers: session.jsonBytes };
}

/** descend(full, rungId, { store, tongue }) → the artifact of a rung: every layer cut to what that rung keeps (kbundle writes it as one file, and says what each layer weighs) */
export function descend(full, rungId, { store, tongue } = {}) {
  const R = RUNGS[rungId];
  if (!R) return null;
  if (!R.i8) return null;
  if (!full) return null;
  if (!full.mem) return null;
  if (!full.mem.snap) return null;
  if (!store) return null;
  if (store.mode !== 'pq') return null;
  const params = squeezeParams(full.mem.model.P), state = squeezeState(full.mem.snap);
  if (!params) return null;
  if (!state) return null;
  const t = full.tiny, tm = tinyModel(t);
  if (!tm) return null;
  const sqrtG = quant8(Float64Array.from(t.G, (g) => Math.sqrt(g)));
  const big = R.big && full.big ? full.big.bytes : null;
  const world = R.world && full.world ? full.world.pred.layers.map((L) => ({ nIn: L.nIn, nOut: L.nOut, W: quant8(L.W), b: quant8(L.b) })) : null;
  const art = {
    rung: rungId, seed: full.seed, K: full.K, topics: full.topics.slice(), items: full.items.map((it) => ({ id: it.id, topic: it.topic, text: it.text, source: it.source })),
    mem: { cfg: { ...full.mem.model.cfg, window: null }, params, state, chars: full.mem.chars, turns: full.mem.turns },
    tiny: { bytes: tm.bytes, sqrtG, Gb: Float32Array.from(t.Gb), seen: t.seen }, big, world,
    store: { sq: squeezeBooks(store.model), codes: store.codes, k: store.model.shape.k }, coord: { ...full.coord }, asked: full.asked, escalated: full.escalated,
    readIds: full.readIds.slice(), spent: full.spent, tongue: tongue || null,
  };
  return { art, rung: R };
}

/** thaw(art) → the weave's mind rebuilt from the artifact's bytes alone */
export function thaw(art) {
  if (!art || !art.mem) return null;
  const P = restoreParams(art.mem.params), snap = restoreState(art.mem.state);
  if (!P) return null;
  if (!snap) return null;
  const model = { kind: 'ttt', cfg: { ...art.mem.cfg, window: art.mem.cfg.window == null ? Infinity : art.mem.cfg.window }, P };
  const mind = newMind({ model, topics: art.topics, items: art.items.map((it) => ({ ...it })), seed: art.seed });
  if (!mind) return null;
  mind.mem = newMemory(model);
  mind.mem.snap = snap; mind.mem.chars = art.mem.chars; mind.mem.turns = art.mem.turns;
  const m = funpack(art.tiny.bytes), sg = dequant8(art.tiny.sqrtG);
  if (!m) return null;
  if (!sg) return null;
  mind.tiny = { K: m.K, D: m.D, W: Float64Array.from(m.w, (v) => v * m.scale), G: Float64Array.from(sg, (g) => g * g + 1e-8), b: Float64Array.from(m.bias, (v) => v * m.scale), Gb: Float64Array.from(art.tiny.Gb), seen: art.tiny.seen };
  mind.big = null;
  if (art.big) { const bm = funpack(art.big); if (!bm) return null; mind.big = { model: bm, bytes: art.big }; }
  if (art.world) {
    const world = newWorld(1);
    if (art.world.length !== world.pred.layers.length) return null;
    for (let i = 0; i < art.world.length; i++) {
      const W2 = dequant8(art.world[i].W), b2 = dequant8(art.world[i].b);
      if (!W2) return null;
      if (!b2) return null;
      world.pred.layers[i].W.set(W2); world.pred.layers[i].b.set(b2);
    }
    mind.world = world;
  }
  mind.readIds = art.readIds.slice(); mind.spent = art.spent; mind.coord = { ...art.coord }; mind.asked = art.asked; mind.escalated = art.escalated;
  return mind;
}

/** thawStore(art) → the recall store from the artifact's codes and books */
export function thawStore(art) {
  if (!art || !art.store) return null;
  return storeFromCodes(art.items, restoreBooks(art.store.sq), art.store.codes);
}

/** session(records, traffic, dims, reg) → what one standard session costs in bytes, by the old way and the new: answers as pretty JSON or by name,
 *  messages in words or in the tongue; `table` is the tongue's table and `send` its encoder */
export function session(records, traffic, words, tongueSend, reg) {
  let jsonBytes = 0, templateBytes = 0, wordsBytes = 0, tongueBytes = 0;
  for (const r of records) { jsonBytes += plainBytes(r); const b = tEncode(reg, 'answer', r); templateBytes += b ? b.length : 0; }
  for (const m of traffic) { wordsBytes += new TextEncoder().encode(words(m)).length; tongueBytes += tongueSend(m).length; }
  return { jsonBytes, templateBytes, wordsBytes, tongueBytes, records: records.length, messages: traffic.length };
}
export { sumBytes };
