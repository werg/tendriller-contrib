import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { readTemplates, templateCatalog, TEMPLATE_CATALOG_FORMAT } from '../distribution/templates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha256 = (/** @type {Buffer} */ bytes) => createHash('sha256').update(bytes).digest('hex');

test('global template catalog pins exact archive bytes and the canonical template payload', () => {
  const entries = readTemplates(root);
  assert.ok(entries.length >= 5, 'ships all 5 official downloadable templates');
  const names = entries.map(e => e.name);
  for (const expected of ['call', 'decision-log', 'habit-tracker', 'inventory', 'knowledge']) {
    assert.ok(names.includes(expected), `global catalog includes ${expected}`);
  }

  /** @type {ReturnType<typeof templateCatalog>} */
  const index = JSON.parse(readFileSync(resolve(root, 'templates/index.json'), 'utf8'));
  assert.equal(index.format, TEMPLATE_CATALOG_FORMAT);
  assert.deepEqual(index, templateCatalog(entries, { includeArchiveHashes: false }));

  const builtIndexPath = resolve(root, 'dist/static/templates/index.json');
  /** @type {ReturnType<typeof templateCatalog> | null} */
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
      assert.ok(builtRecord, entry.name);
      const bytes = readFileSync(builtArchive);
      assert.equal(builtRecord.sha256, sha256(bytes));
      assert.equal(builtRecord.size, bytes.byteLength);
      // zlib may encode the same canonical TAR differently across Node versions.
      assert.deepEqual(gunzipSync(bytes), gunzipSync(entry.archiveBytes));
    }
  }
});

test('templates keep key groups in the tendril.json the page loader reads', () => {
  for (const { name, directory, manifest } of readTemplates(root)) {
    const page = JSON.parse(readFileSync(resolve(directory, 'tendril.json'), 'utf8'));
    assert.equal(page.format, 'tendriller-page/v1', `${name}: tendril.json format`);
    assert.equal(page.name, name, `${name}: tendril.json name`);
    // Tendriller reads a page's groups from its tendril.json and ignores template.json groups once one exists.
    assert.equal(manifest.groups, undefined, `${name}: declare key groups in tendril.json, not template.json`);
  }
  // The Just-me topic stays owner-only and unreadable by agents only while this declaration is loaded.
  const knowledge = JSON.parse(readFileSync(resolve(root, 'templates/knowledge/tendril.json'), 'utf8'));
  assert.deepEqual(knowledge.groups, { personal: { members: ['owner'], agents: false, topics: ['personal'] } });
});
