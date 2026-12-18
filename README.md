**Live: https://sjgant80-hub.github.io/konomi-mesh/**

# Konomi Mesh

One sovereign mind that keeps working as the device gets smaller. Load your own notes: the mind reads them, remembers and learns you, and answers
with a sentence of your own text or says it does not know. Then slide it down a device ladder (laptop, phone, tiny CPU-only node, mesh) and watch the
same mind, Konomi-compressed, run at every rung with its real footprint and its honest quality on your notes. Export the compressed mind as one small
file and run it offline. Nothing leaves your device.

| | the sealed run, on books nothing was trained on |
| --- | --- |
| **K1 · footprint** | **pass** · the phone mind is **4.41×** smaller than the laptop mind and the tiny-node mind **9.75×** (memory, models, messages, answers; every layer as bytes in the real file, read back byte for byte) |
| **K2 · still the grail** | **two checks red, kept** · whole-turn recall 0.950 against 0.956, refuses 1.00, quotes 100% word for word, the memory keeps 99.8% of its help; red: adapt-after-reload bar was an absolute number, and the tiny node's vectors alone find the note 44.4 points less often than the full vectors (bar 43.75). Named causes on the page |
| **K3 · mesh comms** | **pass** · 4 to 64 nodes give the same answer as one node 97–98% of the time; a reply is 2.1–2.4 bytes against 19 in words (11–12.6× in bits), and a node sends fewer bytes as the mesh grows |
| **K4 · phone-class** | measured on the live page at a 375-pixel phone viewport with touch emulation: see [data/k4.json](data/k4.json) |

The claims were registered in [CLAIMS.md](CLAIMS.md) and frozen in [SEAL.json](SEAL.json) before the run. The verdicts and the numbers are on the live
page, worked out in your browser from [data/run.json](data/run.json).

## What is measured, what is simulated, what is projected

| | |
| --- | --- |
| **Measured** | the bytes of every layer (the lengths of the sections of the real file, read back before they are quoted); recall, routing and the memory's help on unseen notes at each rung; the bytes of every mesh reply; the page at a phone viewport |
| **Simulated** | the mesh nodes run in one process on one device; each sees only its share of the notes; the bytes on the wire are counted |
| **Projected** | a real chip with 4 MB (from Thomas Frumkin's FemtoLLM spec); a mesh of a billion nodes (arithmetic on the measured bytes per node) |

## The ladder

| Rung | What runs |
| --- | --- |
| Laptop | the weave's mind as it is: float weights, 768-number memory vectors, messages in words, answers as JSON |
| Phone | the FemtoLLM int8 tier on every table of numbers, memory vectors in 12 bytes, the big node kept, messages in the dot-cube tongue, answers by name |
| Tiny CPU node | the same cut, smaller books, the small node alone (no big node, no planner): the 4 MB femto tier, CPU only |
| Mesh | N nodes, each holding a share of the notes, answering together in the tongue, about two bytes a reply |

```
node --test test/*.test.mjs                 # every kernel's tests, the page build, the house standard
node scripts/make-page.mjs                  # build index.html and dist/mesh-runner.mjs
node scripts/seal.mjs                       # freeze kernels, claims, corpus tools and the model before the sealed run
node scripts/sealed-run.mjs                 # the sealed run → data/run.json
node dist/mesh-runner.mjs mind-node.kmind --ask "a few words"      # the offline runner: no packages, no network
```

<details><summary>How it is built</summary>

- `vendor/organs/`, `vendor/faces/`, `vendor/light/`: the estate's gated kernels, byte for byte, pinned by SHA-256.
- `src/` (the weave's own, byte for byte: `bundle codec memory mind peer plan text tiny`, pinned in `vendor/weave-SOURCE.json`): the weave as sealed on
  its main branch. The round-2 grail edition was still being finished when this was built; this build ports the weave as sealed and says so.
- `src/` (new, each mutation-gated): `ground` (quote or refuse), `embed` (768 numbers from words, no model), `squeeze` (the FemtoLLM int8 tier),
  `store` (recall over full or 12-byte vectors), `template` (answers by name), `quiz` (questions from your own notes), `ladder` (the descent and the
  thaw), `kbundle` (the one file), `measure`, `mesh`, `claims`.
- `page/`: the single-file page; the mind runs in a worker built from the same kernels.

Built from [the house standard](https://github.com/sjgant80-hub/house-standard).

</details>

MIT licence (holder Simon Gant). Built by Kar. Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
