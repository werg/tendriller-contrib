import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { readTemplates, templateCatalog, TEMPLATE_CATALOG_FORMAT } from '../distribution/templates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('global template catalog pins exact archive bytes and the canonical template payload', () => {
  const entries = readTemplates(root);
  assert.ok(entries.length >= 5, 'ships all 5 official downloadable templates');
  const names = entries.map(e => e.name);
  for (const expected of ['call', 'decision-log', 'habit-tracker', 'inventory', 'knowledge']) {
    assert.ok(names.includes(expected), `global catalog includes ${expected}`);
  }

  const index = JSON.parse(readFileSync(resolve(root, 'templates/index.json'), 'utf8'));
  assert.equal(index.format, TEMPLATE_CATALOG_FORMAT);
  assert.deepEqual(index, templateCatalog(entries, { includeArchiveHashes: false }));

  const builtIndexPath = resolve(root, 'dist/static/templates/index.json');
  const builtIndex = existsSync(builtIndexPath) ? JSON.parse(readFileSync(builtIndexPath, 'utf8')) : null;
  for (const entry of entries) {
    const record = index.templates.find(t => t.name === entry.name);
    assert.ok(record, entry.name);
    const pathname = new URL(record.archive, index.catalogUrl).pathname;
    assert.equal(pathname, `/templates/${entry.name}.tgz`);
    assert.equal(record.digest, entry.digest);
    const builtArchive = resolve(root, 'dist/static', '.' + pathname);
    if (existsSync(builtArchive) && builtIndex) {
      const builtRecord = builtIndex.templates.find(t => t.name === entry.name);
      const bytes = readFileSync(builtArchive);
      assert.equal(builtRecord.sha256, sha256(bytes));
      assert.equal(builtRecord.size, bytes.byteLength);
      // zlib may encode the same canonical TAR differently across Node versions.
      assert.deepEqual(gunzipSync(bytes), gunzipSync(entry.archiveBytes));
    }
  }
});
