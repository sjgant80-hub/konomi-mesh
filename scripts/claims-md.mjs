// claims-md.mjs — writes CLAIMS.md from the claims the page judges (src/claims.mjs), so the file the seal freezes and the bars the page applies are one text.
//   node scripts/claims-md.mjs          write CLAIMS.md
//   node scripts/claims-md.mjs --check  exit 1 when CLAIMS.md is not what the claims say
import { readFileSync, writeFileSync } from 'node:fs';
import { CLAIMS } from '../src/claims.mjs';

export const text = () => `# Konomi Mesh: the claims, registered before the sealed run

This file is committed, with the seal (\`SEAL.json\`), before the sealed run is made. It is written by \`scripts/claims-md.mjs\` from \`src/claims.mjs\`,
which is what the page judges the run with, so the bars below and the bars the page applies are one text. The verdicts are worked out from the
recorded run (\`data/run.json\`). A claim that fails stays on the page, failed, in red. No bar is moved after the run.

## What is measured, and on what

- **The corpus.** Eight public-domain books from the \`seal\` bin, chosen by SHA-256 order of the book number and a fixed seed from the books with at least
  250 paragraphs; 80 paragraphs each (150–700 characters), written as one heading per book. A third of the notes (by hash of the note number) are held
  out and are the notes the mind has not seen; the rest are read. The development run (\`--bin dev\`, other books, the same code) set the bars below; the
  \`seal\` bin was not used to train the memory model (the weave's, trained on its \`train\` bin and not changed here) and was not used in this build's development.
- **The mind.** The weave as sealed on its main branch (commit \`cb5a019\`, pinned in \`vendor/weave-SOURCE.json\`): read, its planner practised, its big
  node built. The round-2 grail edition was still being finished when this was built; this build ports the weave as sealed and says so.
- **The questions.** Made from the notes with no model (\`src/quiz.mjs\`, seeded): a cue of six rare words, of three, of two, and a gist of two words
  that a few other notes also hold (each must bring back the note it came from), then five words no note holds, and one rare word of a note beside four
  words no note holds (each must be refused). Forty of each kind.
- **The files.** Each smaller rung is written as one file, read back, written again byte for byte, thawed into the weave's own mind and measured from
  that. The sizes are the lengths of the sections of the file.
- **Measured, simulated, projected.** Bytes, recall, routing and the memory's help are measured. The mesh nodes run in one process on one device, each
  seeing only its share of the notes, with the bytes counted on the wire: simulated. A real 4 MB chip and a mesh of a billion are projected: from the
  FemtoLLM spec and by arithmetic on the measured bytes per node. The page says so wherever it shows them.

## The claims

${CLAIMS.map((c) => `**${c.id} · ${c.name}.** ${c.bar.charAt(0).toUpperCase() + c.bar.slice(1)}.

${c.checks.map((k) => `- \`${k.a}${k.b ? ' vs ' + k.b : ''}\` ${k.op} ${k.bar}${k.f === 'ratio' ? ' (a ratio)' : k.f === 'diff' ? ' (a difference)' : ''}`).join('\n')}
`).join('\n')}
K4 is measured on the live page by \`scripts/phone-walk.js\` in the browser pane at a 375-pixel viewport with its touch emulation (five touch points; its taps arrive
as clicks), and recorded in \`data/k4.json\`. A chip is never claimed to have run.
`;
if (process.argv[1] && process.argv[1].endsWith('claims-md.mjs')) {
  if (process.argv.includes('--check')) { const same = readFileSync('CLAIMS.md', 'utf8').split('\r\n').join('\n') === text(); console.log(same ? 'CLAIMS.md is what the claims say' : 'CLAIMS.md differs from the claims'); process.exit(same ? 0 : 1); }
  writeFileSync('CLAIMS.md', text());
  console.log('CLAIMS.md written');
}
