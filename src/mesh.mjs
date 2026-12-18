// mesh.mjs — many small nodes that answer together. Thomas Frumkin's Konomi vision is a mesh of a billion nodes, each of them enough on a plain CPU: here the
// user's notes are shared out over N sovereign femto nodes, each holding only its own share (a small node, 12-byte memory vectors of its notes, the notes'
// words). A question goes out; each node answers from what it holds, in the tongue, a message of about two bytes; the answers are read together.
//   split(items, N, seed)            the notes dealt to N nodes by a hash of the note's number (the same deal every time)
//   makeNode(i, share, opt)          a node: its small femto trained on its share, its recall store over its share (the books are shared by every node)
//   reply(node, question)            what the node says (a meaning) and what it keeps (its best note)
//   gather(replies)                  the mesh's answer: the topic by weighted vote, the note from the surest node, or a refusal when every node holds back
//   hops(N, fanout)                  how many levels a tree of N nodes needs
//   perNodeBytes / treeBytes         the bytes on the wire for one question, per node and in all
// Each node's code reads only its own share (held by a test); the nodes here run in one process on one device, and that is the word the page uses for it.
// Pure and total: a bad input yields null, never an exception.
import { newTiny, fitRows, rowsOf, tinyModel, answer, D as TD } from './tiny.mjs';
import { buildStore, ask, footprint } from './store.mjs';
import { sureOf } from './peer.mjs';
import { hash32 } from './embed.mjs';

export const WEIGHT = { unsure: 0, maybe: 1, likely: 2, certain: 3 };

/** shardOf(id, N, seed) → the node a note goes to */
export const shardOf = (id, N, seed = 0) => hash32(String(id), 0x811c9dc5 ^ (seed >>> 0)) % N;

/** split(items, N, seed) → N lists, each note in exactly one */
export function split(items, N, seed = 0) {
  if (!Array.isArray(items) || !Number.isInteger(N) || N < 1) return null;
  const out = Array.from({ length: N }, () => []);
  for (const it of items) out[shardOf(it.id, N, seed)].push(it);
  return out;
}

/** makeNode(i, share, { K, model, seed }) → a node, or null when it has nothing to hold */
export function makeNode(i, share, { K, model, seed = 1 } = {}) {
  if (!Array.isArray(share) || !share.length || !model) return null;
  const st = newTiny(K);
  if (!st) return null;
  fitRows(st, rowsOf(share), 2, seed + i);
  const tm = tinyModel(st);
  if (!tm) return null;
  const store = buildStore(share, { mode: 'pq', model }), f = footprint(store);
  return { i, n: share.length, tiny: tm.model, tinyBytes: tm.bytes.length, store, bytes: { tiny: tm.bytes.length, vectors: f.vectors, books: f.books, words: f.words } };
}

/** reply(node, question) → { meaning, id, topic, coverage, quote }: the meaning is all the node says on the wire; the rest it keeps until it is asked for it */
export function reply(node, question) {
  if (!node || typeof question !== 'string') return null;
  const r = ask(node.store, question), t = answer(node.tiny, question);
  if (r.refused) return { meaning: { intent: 'hold', topic: 't' + (t ? t.top : 0), sure: 'unsure', cost: 'tiny' }, id: -1, topic: -1, coverage: 0, quote: '' };
  return { meaning: { intent: 'answer', topic: 't' + r.topic, sure: sureOf(r.coverage), cost: 'tiny' }, id: r.id, topic: r.topic, coverage: r.coverage, quote: r.quote };
}

/** gather(meanings) → the mesh's reading of the nodes' messages: { refused, topic, winner } — winner is the index of the surest answering node (the lower one on a tie) */
export function gather(meanings) {
  if (!Array.isArray(meanings)) return null;
  const votes = new Map();
  let winner = -1, best = -1;
  meanings.forEach((m, i) => {
    if (!m || m.intent !== 'answer') return;
    const w = WEIGHT[m.sure] ?? 0;
    votes.set(m.topic, (votes.get(m.topic) || 0) + w + 1);
    if (w > best) { best = w; winner = i; }
  });
  if (winner < 0) return { refused: true, topic: '', winner: -1 };
  let top = '', tv = -1;
  for (const [t, v] of votes) if (v > tv) { tv = v; top = t; }
  return { refused: false, topic: top, winner };
}

/** hops(N, fanout) → the levels a tree of N nodes needs when each node hears from at most `fanout` others (1 for a lone node) */
export function hops(N, fanout = 32) {
  if (!Number.isInteger(N) || N < 1 || !Number.isInteger(fanout) || fanout < 2) return null;
  let levels = 0, reach = 1;
  while (reach < N) { reach *= fanout; levels++; }
  return Math.max(1, levels);
}

/** treeBytes(N, perNode, noteBytes) → the bytes on the wire for one question when the answers are merged up a tree: every node sends one message of perNode bytes
 *  upward, and the one winning node sends its note's number once; per node it stays perNode however large N is */
export const treeBytes = (N, perNode, noteBytes = 2) => ({ total: N * perNode + noteBytes, perNode, notes: noteBytes });
