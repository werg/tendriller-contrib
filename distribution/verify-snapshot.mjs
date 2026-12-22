// Rebuild the canonical archive from the exported tree, checking every member against the manifest.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packSnapshot } from './snapshot-archive.mjs';
import { walk } from './catalog.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const site = join(dist, 'static');
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
const digest = (/** @type {Buffer} */ bytes) => createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.format, 'tendriller-cookbook-snapshot');
assert.equal(manifest.artifacts.length, 1);
const [artifact] = manifest.artifacts;
assert.equal(artifact.file, `tendriller-cookbooks-${manifest.version}.tgz`);
const archive = readFileSync(join(dist, artifact.file));
assert.equal(digest(archive), artifact.sha256);
assert.ok(archive.equals(packSnapshot(site)), 'Snapshot archive differs from the exported tree');
const files = walk(site).map(path => ({ path: relative(site, path).replaceAll('\\', '/'), sha256: digest(readFileSync(path)) }));
assert.deepEqual(files, manifest.files);
console.log(`Verified ${files.length} files in ${artifact.file}.`);
