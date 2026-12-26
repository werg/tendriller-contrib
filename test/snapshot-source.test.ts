import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { snapshotSource } from '../distribution/snapshot-source.ts';

function checkout(t: TestContext): { root: string; commit: string; git: (...args: string[]) => string } {
  const root = mkdtempSync(join(tmpdir(), 'cookbook-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args: string[]): string => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '--template=', '--quiet');
  writeFileSync(join(root, '.gitignore'), 'dist/\nnode_modules/\ncookbooks/*.local\n');
  writeFileSync(join(root, 'README.md'), 'Tracked source\n');
  git('add', '.');
  git('-c', 'user.name=Snapshot test', '-c', 'user.email=snapshot@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'Initial snapshot');
  return { root, commit: git('rev-parse', 'HEAD'), git };
}

test('clean snapshots bind an asserted source to the actual checkout', t => {
  const { root, commit } = checkout(t);
  assert.deepEqual(snapshotSource(root), { commit, dirty: false });
  assert.deepEqual(snapshotSource(root, commit), { commit, dirty: false });
  assert.throws(() => snapshotSource(root, 'f'.repeat(40)), /differs from the actual checkout/);
  assert.throws(() => snapshotSource(root, 'main'), /full Git commit SHA/);
});

test('ignored files inside exported content cannot claim clean provenance', t => {
  const { root, commit } = checkout(t);
  mkdirSync(join(root, 'cookbooks'));
  writeFileSync(join(root, 'cookbooks/private.local'), 'Ignored but included by the snapshot copy\n');
  assert.equal(execFileSync('git', ['check-ignore', 'cookbooks/private.local'], { cwd: root, encoding: 'utf8' }).trim(), 'cookbooks/private.local');
  assert.equal(execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' }).trim(), '');
  assert.deepEqual(snapshotSource(root, commit), { commit, dirty: true });
});
