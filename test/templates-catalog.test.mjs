import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTemplates, templateCatalog, TEMPLATE_CATALOG_FORMAT } from '../distribution/templates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('global template catalog packs every official template deterministically with matching SHA-256 hashes', () => {
  const entries = readTemplates(root);
  assert.ok(entries.length >= 5, 'ships all 5 official downloadable templates');
  const names = entries.map(e => e.name);
  for (const expected of ['call', 'decision-log', 'habit-tracker', 'inventory', 'knowledge']) {
    assert.ok(names.includes(expected), `global catalog includes ${expected}`);
  }

  const index = JSON.parse(readFileSync(resolve(root, 'templates/index.json'), 'utf8'));
  assert.equal(index.format, TEMPLATE_CATALOG_FORMAT);
  assert.deepEqual(index, templateCatalog(entries));

  for (const entry of entries) {
    const record = index.templates.find(t => t.name === entry.name);
    assert.ok(record, entry.name);
    const pathname = new URL(record.archive, index.catalogUrl).pathname;
    assert.equal(pathname, `/templates/${entry.name}.tgz`);
    assert.equal(record.sha256, sha256(entry.archiveBytes));
    assert.equal(record.size, entry.archiveBytes.byteLength);
    const builtArchive = resolve(root, 'dist/static', '.' + pathname);
    if (existsSync(builtArchive)) {
      assert.equal(sha256(readFileSync(builtArchive)), record.sha256);
    }
  }
});
