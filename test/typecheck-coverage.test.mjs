import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportPaths, uncovered } from '../distribution/typecheck.mjs';

test('the type-check gate names each JavaScript file that no project covers', () => {
  const root = resolve('/repository');
  const checked = new Set([resolve(root, 'distribution/build.mjs')]);
  assert.deepEqual(uncovered(root, ['distribution/build.mjs', 'README.md', 'catalog.json'], checked), []);
  assert.deepEqual(uncovered(root, ['distribution/build.mjs', 'guides/new.mjs', 'tool.js'], checked),
    ['guides/new.mjs', 'tool.js']);
});

test('the type-check gate asks for the Tendriller checkout and does not guess one', () => {
  const script = fileURLToPath(new URL('../distribution/typecheck.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--tendriller DIR/u);
});

test('each export with declarations is mapped, and an unbuilt package is refused', t => {
  const directory = mkdtempSync(join(tmpdir(), 'typecheck-package-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  assert.throws(() => exportPaths(directory), /build it first/u);
  const manifest = { name: '@example/pkg', exports: {
    '.': { types: './index.d.mts' }, './ui/*': { types: './ui/*.d.mts' }, './schema': './schema.json' } };
  writeFileSync(join(directory, 'package.json'), JSON.stringify(manifest));
  assert.throws(() => exportPaths(directory), /has no declarations/u);
  writeFileSync(join(directory, 'index.d.mts'), '');
  assert.deepEqual(exportPaths(directory), {
    '@example/pkg': [join(directory, 'index.d.mts')], '@example/pkg/ui/*': [join(directory, 'ui/*.d.mts')] });
});
