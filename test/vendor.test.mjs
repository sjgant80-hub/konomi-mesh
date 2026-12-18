import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url);
const check = (rec) => { for (const [path, f] of Object.entries(rec.files)) { const bytes = readFileSync(new URL(path, root)); assert.equal(createHash('sha256').update(bytes).digest('hex'), f.sha256, `${path} is not the pinned file`); assert.equal(bytes.length, f.bytes); } return Object.keys(rec.files).length; };
test('the weave\'s kernels are the ones its main branch holds, byte for byte', () => {
  const src = JSON.parse(readFileSync(new URL('vendor/weave-SOURCE.json', root), 'utf8'));
  assert.match(src.commit, /^[0-9a-f]{40}$/); assert.equal(src.repo, 'sjgant80-hub/the-weave');
  assert.equal(check(src), 8);
});
test('the twelve-faces cut and its search are the ones twelve-faces holds, byte for byte', () => {
  const src = JSON.parse(readFileSync(new URL('vendor/faces/SOURCE.json', root), 'utf8'));
  assert.match(src.commit, /^[0-9a-f]{40}$/); assert.equal(src.repo, 'sjgant80-hub/twelve-faces');
  assert.equal(check(src), 2);
});
test('CLAIMS.md is what the claims the page judges say', async () => {
  const { text } = await import('../scripts/claims-md.mjs');
  assert.equal(readFileSync(new URL('CLAIMS.md', root), 'utf8').split('\r\n').join('\n'), text());
});
