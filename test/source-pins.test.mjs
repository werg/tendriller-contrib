import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the repository and CI use the same immutable Tendriller source', () => {
  const source = readFileSync(new URL('../TENDRILLER_SOURCE', import.meta.url), 'utf8').trim();
  assert.match(source, /^[0-9a-f]{40}$/, 'TENDRILLER_SOURCE must name a full commit SHA');
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const pins = [...workflow.matchAll(/^\s*TENDRILLER_SOURCE:\s*(\S+)\s*$/gm)];
  assert.equal(pins.length, 1, 'CI must declare exactly one Tendriller source pin');
  assert.equal(pins[0][1], source, 'update the root and workflow Tendriller source pins together');
});
