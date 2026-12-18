# Konomi Mesh: the claims, registered before the sealed run

This file is committed, with the seal (`SEAL.json`), before the sealed run is made. It is written by `scripts/claims-md.mjs` from `src/claims.mjs`,
which is what the page judges the run with, so the bars below and the bars the page applies are one text. The verdicts are worked out from the
recorded run (`data/run.json`). A claim that fails stays on the page, failed, in red. No bar is moved after the run.

## What is measured, and on what

- **The corpus.** Eight public-domain books from the `seal` bin, chosen by SHA-256 order of the book number and a fixed seed from the books with at least
  250 paragraphs; 80 paragraphs each (150–700 characters), written as one heading per book. A third of the notes (by hash of the note number) are held
  out and are the notes the mind has not seen; the rest are read. The development run (`--bin dev`, other books, the same code) set the bars below; the
  `seal` bin was not used to train the memory model (the weave's, trained on its `train` bin and not changed here) and was not used in this build's development.
- **The mind.** The weave as sealed on its main branch (commit `cb5a019`, pinned in `vendor/weave-SOURCE.json`): read, its planner practised, its big
  node built. The round-2 grail edition was still being finished when this was built; this build ports the weave as sealed and says so.
- **The questions.** Made from the notes with no model (`src/quiz.mjs`, seeded): a cue of six rare words, of three, of two, and a gist of two words
  that a few other notes also hold (each must bring back the note it came from), then five words no note holds, and one rare word of a note beside four
  words no note holds (each must be refused). Forty of each kind.
- **The files.** Each smaller rung is written as one file, read back, written again byte for byte, thawed into the weave's own mind and measured from
  that. The sizes are the lengths of the sections of the file.
- **Measured, simulated, projected.** Bytes, recall, routing and the memory's help are measured. The mesh nodes run in one process on one device, each
  seeing only its share of the notes, with the bytes counted on the wire: simulated. A real 4 MB chip and a mesh of a billion are projected: from the
  FemtoLLM spec and by arithmetic on the measured bytes per node. The page says so wherever it shows them.

## The claims

**K1 · The compressed mind is far smaller than the grail.** On the sealed books, counting the memory weights and state, the small and big nodes, the planner, the memory vectors with their books, the messages and the answers, each as bytes in the real file: the phone mind is at least 4× smaller than the laptop mind and the tiny-node mind at least 8× smaller; the memory vectors are at least 200× smaller; messages at least 7× and answers at least 15× smaller; the files read back byte for byte, and the offline runner, a separate process with no packages, answers the same as the mind in the page; the tiny node file is under 4 MiB.

- `rungs.laptop.bytesModel vs rungs.phone.bytesModel` >= 4 (a ratio)
- `rungs.laptop.bytesModel vs rungs.node.bytesModel` >= 8 (a ratio)
- `layers.laptop.vectors vs layers.node.vectors` >= 200 (a ratio)
- `layers.laptop.messages vs layers.phone.messages` >= 7 (a ratio)
- `layers.laptop.answers vs layers.phone.answers` >= 15 (a ratio)
- `rungs.phone.reloadExact` === 1
- `rungs.node.reloadExact` === 1
- `rungs.node.runnerSame` === 1
- `rungs.node.file` <= 4194304

**K2 · The compressed mind is still the grail.** On your notes the smaller minds recall and adapt within a stated cost of the laptop mind: finds the note from a few of its words within 1/32 (phone) and 1/16 (node); refuses what it should not know at least 15 times in 16 and never less than the laptop by more than 1/64; every quotation is word for word; the memory keeps at least 7/8 of its help on unseen notes and still adapts after the file is read back; the phone routes within 1/32 and the tiny node within 3/16 of the laptop; the planner picks the same first move at least 7 times in 8; and the cost of the lossy vectors alone, with the word index switched off, is stated: within 1/4 of the laptop on the phone and within 7/16 on the tiny node.

- `k2.rungs.laptop.recall.cues vs k2.rungs.phone.recall.cues` <= 0.03125 (a difference)
- `k2.rungs.laptop.recall.cues vs k2.rungs.node.recall.cues` <= 0.0625 (a difference)
- `k2.rungs.phone.recall.refuses` >= 0.9375
- `k2.rungs.node.recall.refuses` >= 0.9375
- `k2.rungs.laptop.recall.refuses vs k2.rungs.node.recall.refuses` <= 0.015625 (a difference)
- `k2.rungs.laptop.recall.grounded` === 1
- `k2.rungs.phone.recall.grounded` === 1
- `k2.rungs.node.recall.grounded` === 1
- `k2.rungs.phone.adapt.gain vs k2.rungs.laptop.adapt.gain` >= 0.875 (a ratio)
- `k2.rungs.node.adapt.gain vs k2.rungs.laptop.adapt.gain` >= 0.875 (a ratio)
- `k2.rungs.phone.adapt.continue.after vs k2.rungs.phone.adapt.continue.before` >= 0.0009765625 (a difference)
- `k2.rungs.laptop.route.acc vs k2.rungs.phone.route.acc` <= 0.03125 (a difference)
- `k2.rungs.laptop.route.acc vs k2.rungs.node.route.acc` <= 0.1875 (a difference)
- `k2.planner.same` >= 0.875
- `k2.rungs.laptop.recall.denseOnly.cues vs k2.rungs.phone.recall.denseOnly.cues` <= 0.25 (a difference)
- `k2.rungs.laptop.recall.denseOnly.cues vs k2.rungs.node.recall.denseOnly.cues` <= 0.4375 (a difference)

**K3 · A mesh answers like one node, in two bytes a reply.** N sovereign nodes, each holding only its share of your notes, give the same answer as one node holding all of them at least 15 times in 16, at 8 and at 32 nodes; each reply travels in the tongue in at most 2.5 bytes and at least 7× fewer than the same reply in words, and reads back exactly; the bytes a node sends do not grow from 4 to 64 nodes (within 1/8).

- `k3.rows.1.agree` >= 0.9375
- `k3.rows.3.agree` >= 0.9375
- `k3.rows.1.lossless` === 1
- `k3.rows.3.lossless` === 1
- `k3.rows.3.tongueBytesPerMsg` <= 2.5
- `k3.rows.3.wordsBytesPerMsg vs k3.rows.3.tongueBytesPerMsg` >= 7 (a ratio)
- `k3.rows.4.tongueBytesPerMsg vs k3.rows.0.tongueBytesPerMsg` <= 1.125 (a ratio)
- `k3.rows.3.refuse` >= 0.9375

**K4 · It runs at a phone, with touch, under a stated size.** In a real browser at a 375-pixel-wide phone viewport with touch emulation: the page does not scroll sideways, every control is at least 44 pixels, the whole flow (build, slide every rung, ask, export, load the file back) works and the loaded file gives the same answer, and the page makes no network call; the phone file and the tiny-node file, read in that run, are each under 1 MiB.

- `k4.viewport` <= 390
- `k4.touch` === 1
- `k4.overflow` === 0
- `k4.tapMin` >= 44
- `k4.flowOk` === 1
- `k4.sameAnswer` === 1
- `k4.netCalls` === 0
- `k4.phoneFile` <= 1048576
- `k4.nodeFile` <= 1048576

K4 is measured on the live page by `scripts/phone-walk.js` in the browser pane at a 375-pixel viewport with its touch emulation (five touch points; its taps arrive
as clicks), and recorded in `data/k4.json`. A chip is never claimed to have run.
