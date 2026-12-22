import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { captureContribSource, verifyContribSource, verifyPackedComposition } from '../cookbooks/run-a-peer-application/checks/packed-composition.mjs';

function fixture() {
  const source = '1'.repeat(40), sourceTree = '2'.repeat(40);
  const packages = ['@tendriller/core', '@tendriller/kit'].map((name, index) => ({
    name, sha256: String(index + 3).repeat(64),
    manifest: { name, version: '0.3.0', tendriller: { sourceCommit: source } },
  }));
  const proof = { repository: 'werg/tendriller', source, sourceTree, dirty: false,
    artifacts: packages.map(({ name, sha256, manifest }) => ({ name, sha256, version: manifest.version })) };
  return { packages, proof };
}

test('clean release qualification binds both supplied archives to the same source', () => {
  const { packages, proof } = fixture();
  assert.deepEqual(verifyPackedComposition(proof, packages), {
    repository: proof.repository, source: proof.source, sourceTree: proof.sourceTree, dirty: false,
  });
});

test('a clean peer archive cannot qualify a dirty Tendriller composition', () => {
  const { packages, proof } = fixture();
  proof.dirty = true;
  assert.throws(() => verifyPackedComposition(proof, packages), /clean Tendriller composition/);
  assert.equal(verifyPackedComposition(proof, packages, { development: true })?.dirty, true);
});

test('another archive or ambiguous artifact record cannot satisfy composition binding', () => {
  const { packages, proof } = fixture();
  const wrongHash = structuredClone(proof);
  wrongHash.artifacts[1].sha256 = 'f'.repeat(64);
  assert.throws(() => verifyPackedComposition(wrongHash, packages), /archive differs/);
  proof.artifacts.push({ ...proof.artifacts[0] });
  assert.throws(() => verifyPackedComposition(proof, packages), /exactly one/);
});

test('a package stamped from another source cannot borrow a clean composition', () => {
  const { packages, proof } = fixture();
  packages[1].manifest.tendriller.sourceCommit = 'a'.repeat(40);
  assert.throws(() => verifyPackedComposition(proof, packages), /source differs/);
});

test('missing composition evidence is permitted only for explicitly unqualified development', () => {
  const { packages } = fixture();
  assert.throws(() => verifyPackedComposition(null, packages), /requires --composition/);
  assert.equal(verifyPackedComposition(null, packages, { development: true }), null);
  assert.equal(verifyPackedComposition(null, []), null);
});


/** @param {import('node:test').TestContext} t */
function checkout(t) {
  const root = mkdtempSync(join(tmpdir(), 'contrib-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q');
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.name=Contrib qualification test', '-c', 'user.email=qualification@example.test', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'Fixture source');
  };
  writeFileSync(join(root, 'fixture.mjs'), 'export const value = 7;\n');
  commit();
  return { root, git, commit };
}
const sha256 = (/** @type {string} */ value) => createHash('sha256').update(value).digest('hex');

test('clean Contrib qualification binds tested bytes to the actual implementation commit', t => {
  const { root, git } = checkout(t);
  const captured = captureContribSource(root);
  assert.deepEqual(captured, {
    repository: 'werg/tendriller-contrib', source: git('rev-parse', 'HEAD'),
    sourceTree: git('rev-parse', 'HEAD^{tree}'), dirty: false,
  });
  const payloads = [['fixture.mjs', sha256('export const value = 7;\n')]];
  assert.deepEqual(verifyContribSource(root, captured, payloads), { ...captured, files: Object.fromEntries(payloads) });
  assert.throws(() => verifyContribSource(root, captured, [['fixture.mjs', 'f'.repeat(64)]]), /differs from the implementation commit/);
});

test('uncommitted Contrib edits and untracked files cannot borrow a clean source label', t => {
  const { root } = checkout(t);
  const captured = captureContribSource(root);
  writeFileSync(join(root, 'fixture.mjs'), 'export const value = 8;\n');
  assert.throws(() => captureContribSource(root), /clean Contrib checkout/);
  assert.throws(() => verifyContribSource(root, captured, []), /clean Contrib checkout/);
  assert.equal(captureContribSource(root, { development: true }).dirty, true);
  writeFileSync(join(root, 'fixture.mjs'), 'export const value = 7;\n');
  writeFileSync(join(root, 'new-fixture.mjs'), 'export const value = 9;\n');
  assert.throws(() => captureContribSource(root), /clean Contrib checkout/);
});

test('source movement and noncanonical or duplicate payload paths invalidate qualification', t => {
  const { root, commit } = checkout(t);
  const captured = captureContribSource(root);
  const payload = ['fixture.mjs', sha256('export const value = 7;\n')];
  assert.throws(() => verifyContribSource(root, captured, [payload, payload]), /must be unique/);
  assert.throws(() => verifyContribSource(root, captured, [['../fixture.mjs', payload[1]]]), /relative and canonical/);
  writeFileSync(join(root, 'fixture.mjs'), 'export const value = 8;\n');
  commit();
  assert.throws(() => verifyContribSource(root, captured, [payload]), /source changed/);
});

test('release qualification requires the checkout root and never invents source for an unpacked directory', t => {
  const { root } = checkout(t);
  const child = join(root, 'nested');
  mkdirSync(child);
  assert.throws(() => captureContribSource(child), /Contrib Git checkout root/);
  const unpacked = mkdtempSync(join(tmpdir(), 'contrib-unpacked-'));
  t.after(() => rmSync(unpacked, { recursive: true, force: true }));
  assert.throws(() => captureContribSource(unpacked), /Contrib Git checkout root/);
  assert.deepEqual(captureContribSource(unpacked, { development: true }), {
    repository: 'werg/tendriller-contrib', source: null, sourceTree: null, dirty: true,
  });
});
