import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packSnapshot } from '../distribution/snapshot-archive.mjs';

test('tar unpacks a snapshot to the packed files, non-ASCII paths included', t => {
  const root = mkdtempSync(join(tmpdir(), 'cookbook-tar-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source'), target = join(root, 'target');
  const path = join('é'.repeat(40), 'é'.repeat(30) + '.md');
  mkdirSync(join(source, 'é'.repeat(40)), { recursive: true }); mkdirSync(target);
  writeFileSync(join(source, path), 'unicode content');
  writeFileSync(join(root, 'snapshot.tgz'), packSnapshot(source));
  execFileSync('tar', ['-xzf', join(root, 'snapshot.tgz'), '-C', target]);
  assert.equal(readFileSync(join(target, path), 'utf8'), 'unicode content');
});
