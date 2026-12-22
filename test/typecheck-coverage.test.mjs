import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { uncovered } from '../distribution/typecheck.mjs';

test('the type-check gate names each JavaScript file that no project covers', () => {
  const root = resolve('/repository');
  const checked = new Set([resolve(root, 'distribution/build.mjs')]);
  assert.deepEqual(uncovered(root, ['distribution/build.mjs', 'README.md', 'catalog.json'], checked), []);
  assert.deepEqual(uncovered(root, ['distribution/build.mjs', 'guides/new.mjs', 'tool.js'], checked),
    ['guides/new.mjs', 'tool.js']);
});
