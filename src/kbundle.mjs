// kbundle.mjs — the compressed mind as ONE small file, and back. Every layer of a rung's artifact is a section of the file, in the form that rung keeps it:
// the memory's weights and state as int8 blocks, the small node as its FMT1 femto, the planner as int8 blocks, the memory vectors as 12-byte codes with
// their books as int8, the tongue as its table, and the user's notes and bookkeeping coded by LIGHT (lossless). The file ends in its own SHA-256: a changed
// byte is refused. The sizes the page and the claims quote are the lengths of these sections, so the footprint of a layer is the bytes it takes in the file.
//   sections(art) → [[name, bytes]…] · toKmind(art) → bytes · fromKmind(bytes) → art · layerSizes(art or bytes) → { weights, state, tiny, big, planner, vectors, books, tongue, notes, meta, file }
// Pure and total: a bad file yields null, never an exception.
import { encode as lightEncode, decode as lightDecode } from '../vendor/light/codec.mjs';
import { sha256 } from '../vendor/light/sha256.mjs';
import { pack8, unpack8, bytes8 } from './squeeze.mjs';

export const MAGIC = [0x4b, 0x4d, 0x4e, 0x31];   // 'KMN1'
const te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: true });
const STATE = ['M1', 'M2', 'S1', 'S2', 'hist'];
const SEP = '\u0001';
const cat = (parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const f32bytes = (a) => new Uint8Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));
const light = (bytes) => { const r = lightEncode(bytes, null); if (!r.ok) throw new Error(r.why); return r.bytes; };
const unlight = (bytes) => { const r = lightDecode(bytes, null); if (!r.ok) throw new Error(r.why); return r.bytes; };

/** meta(art) → the bookkeeping of an artifact as plain JSON: what the other sections need to be read back */
function metaOf(art) {
  const sources = [...new Set(art.items.map((it) => it.source || ''))];
  return {
    v: 1, rung: art.rung, seed: art.seed, K: art.K, topics: art.topics, sources, items: art.items.map((it) => [it.id, it.topic, sources.indexOf(it.source || '')]),
    mem: { cfg: art.mem.cfg, chars: art.mem.chars, turns: art.mem.turns, tables: Object.entries(art.mem.params).map(([name, t]) => [name, t.r, t.c, t.p.n, t.p.block]),
      state: { filled: art.mem.state.filled, recent: art.mem.state.recent, parts: STATE.map((k) => [k, art.mem.state[k].n, art.mem.state[k].block]) } },
    tiny: { seen: art.tiny.seen, sqrtG: [art.tiny.sqrtG.n, art.tiny.sqrtG.block], gb: art.tiny.Gb.length },
    world: art.world ? art.world.map((L) => [L.nIn, L.nOut, L.W.n, L.W.block, L.b.n, L.b.block]) : null,
    store: { k: art.store.k, shape: art.store.sq.shape, n: art.items.length },
    coord: art.coord, asked: art.asked, escalated: art.escalated, readIds: art.readIds, spent: art.spent,
  };
}

/** sections(art) → the file's sections in order; null for an artifact that is not whole */
export function sections(art) {
  try {
    const meta = metaOf(art), out = [];
    out.push(['meta', light(te.encode(JSON.stringify(meta)))]);
    out.push(['notes', light(te.encode(art.items.map((it) => it.text).join(SEP)))]);
    out.push(['weights', cat(Object.values(art.mem.params).map((t) => pack8(t.p)))]);
    out.push(['state', cat(STATE.map((k) => pack8(art.mem.state[k])))]);
    out.push(['tiny', art.tiny.bytes]);
    out.push(['tinyG', cat([pack8(art.tiny.sqrtG), f32bytes(art.tiny.Gb)])]);
    out.push(['big', art.big || new Uint8Array(0)]);
    out.push(['planner', art.world ? cat(art.world.flatMap((L) => [pack8(L.W), pack8(L.b)])) : new Uint8Array(0)]);
    out.push(['books', cat(art.store.sq.books.map((b) => pack8(b)))]);
    out.push(['codes', art.store.codes]);
    out.push(['tongue', te.encode(art.tongue ? JSON.stringify(art.tongue) : '')]);
    if (out.some(([, b]) => !(b instanceof Uint8Array))) return null;
    return out;
  } catch { return null; }
}

/** toKmind(art) → the file: magic, the number of sections, each as [name length][name][length u32][bytes], then the SHA-256 of all of that */
export function toKmind(art) {
  const secs = sections(art);
  if (!secs) return null;
  const parts = [Uint8Array.from(MAGIC), Uint8Array.of(secs.length)];
  for (const [name, b] of secs) {
    const n = te.encode(name), len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, b.length, true);
    parts.push(Uint8Array.of(n.length), n, len, b);
  }
  const body = cat(parts);
  return cat([body, sha256(body)]);
}

// readSections(bytes) → { name: bytes } or null (the magic, the hash and the lengths all have to hold)
function readSections(bytes) {
  try { return readAll(bytes); } catch { return null; }
}
function readAll(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (MAGIC.some((m, i) => bytes[i] !== m)) return null;
  const body = bytes.subarray(0, Math.max(0, bytes.length - 32)), want = bytes.subarray(Math.max(0, bytes.length - 32)), got = sha256(body);
  if (want.length !== 32) return null;
  if (got.some((b, i) => b !== want[i])) return null;
  const dv = new DataView(body.buffer, body.byteOffset, body.byteLength), out = {};
  let at = 5;
  for (let s = 0; s < body[4]; s++) {
    const nl = body[at++];
    if (at + nl + 4 > body.length) return null;
    const name = td.decode(body.subarray(at, at + nl)); at += nl;
    const len = dv.getUint32(at, true); at += 4;
    if (at + len > body.length) return null;
    out[name] = body.subarray(at, at + len); at += len;
  }
  return at === body.length ? out : null;
}

/** fromKmind(bytes) → the artifact the file holds, or null when it is not a whole file of this format */
export function fromKmind(bytes) {
  try {
    const sec = readSections(bytes);
    if (!sec) return null;
    const meta = JSON.parse(td.decode(unlight(sec.meta)));
    if (meta.v !== 1) return null;
    const texts = td.decode(unlight(sec.notes)).split(SEP);
    if (texts.length !== meta.items.length) return null;
    const items = meta.items.map(([id, topic, s], i) => ({ id, topic, text: texts[i], source: meta.sources[s] }));
    let at = 0;
    const take = (n, block) => { const len = bytes8(n, block), p = unpack8(sec.weights.subarray(at, at + len)); at += len; return p; };
    const params = {};
    for (const [name, r, c, n, block] of meta.mem.tables) { const p = take(n, block); if (!p) return null; params[name] = { p, r, c }; }
    if (at !== sec.weights.length) return null;
    at = 0;
    const state = { filled: meta.mem.state.filled, recent: meta.mem.state.recent };
    for (const [k, n, block] of meta.mem.state.parts) { const len = bytes8(n, block), p = unpack8(sec.state.subarray(at, at + len)); at += len; if (!p) return null; state[k] = p; }
    if (at !== sec.state.length) return null;
    const [gn, gblock] = meta.tiny.sqrtG, glen = bytes8(gn, gblock), sqrtG = unpack8(sec.tinyG.subarray(0, glen));
    if (!sqrtG) return null;
    if (sec.tinyG.length !== glen + 4 * meta.tiny.gb) return null;
    const Gb = new Float32Array(sec.tinyG.slice(glen).buffer);
    let world = null;
    if (meta.world) {
      world = []; at = 0;
      for (const [nIn, nOut, wn, wb, bn, bb] of meta.world) {
        const W = unpack8(sec.planner.subarray(at, at + bytes8(wn, wb))); at += bytes8(wn, wb);
        const b = unpack8(sec.planner.subarray(at, at + bytes8(bn, bb))); at += bytes8(bn, bb);
        if (!W) return null;
        if (!b) return null;
        world.push({ nIn, nOut, W, b });
      }
      if (at !== sec.planner.length) return null;
    }
    const { faces, dim, k } = meta.store.shape, books = [];
    at = 0;
    for (let f = 0; f < faces; f++) { const n = k * (dim / faces), len = bytes8(n, 256), p = unpack8(sec.books.subarray(at, at + len)); at += len; if (!p) return null; books.push(p); }
    if (at !== sec.books.length) return null;
    if (sec.codes.length !== meta.store.n * faces) return null;
    if (!meta.world && sec.planner.length) return null;
    return {
      rung: meta.rung, seed: meta.seed, K: meta.K, topics: meta.topics, items, mem: { cfg: meta.mem.cfg, params, state, chars: meta.mem.chars, turns: meta.mem.turns },
      tiny: { bytes: Uint8Array.from(sec.tiny), sqrtG, Gb, seen: meta.tiny.seen }, big: sec.big.length ? Uint8Array.from(sec.big) : null, world,
      store: { sq: { shape: meta.store.shape, books }, codes: Uint8Array.from(sec.codes), k: meta.store.k }, coord: meta.coord, asked: meta.asked, escalated: meta.escalated,
      readIds: meta.readIds, spent: meta.spent, tongue: sec.tongue.length ? JSON.parse(td.decode(sec.tongue)) : null,
    };
  } catch { return null; }
}

/** layerSizes(x) → the bytes of each layer in the file (x: an artifact or the file's bytes), and the file's whole length */
export function layerSizes(x) {
  const bytes = x instanceof Uint8Array ? x : toKmind(x);
  if (!bytes) return null;
  const sec = readSections(bytes);
  if (!sec) return null;
  const n = (k) => sec[k].length;
  return { weights: n('weights'), state: n('state'), tiny: n('tiny') + n('tinyG'), big: n('big'), planner: n('planner'), vectors: n('codes'), books: n('books'), tongue: n('tongue'), notes: n('notes'), meta: n('meta'), file: bytes.length };
}
