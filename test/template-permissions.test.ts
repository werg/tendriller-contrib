import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('the knowledge template keeps personal notes to the owner, unread by agents', () => {
  const { groups } = JSON.parse(readFileSync(new URL('../templates/knowledge/tendril.json', import.meta.url), 'utf8')) as { groups: unknown };
  assert.deepEqual(groups, { personal: { members: ['owner'], agents: false, topics: ['personal'] } });
});
