import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';

const git = (root, args, encoding) => execFileSync('git', args, {
  cwd: root, encoding, timeout: 10_000, maxBuffer: 16 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'ignore'],
});

/** Identify this checkout before qualification; a source label cannot replace Git evidence. */
export function captureContribSource(root, { development = false } = {}) {
  let source, sourceTree, dirty;
  try {
    // .native: on Windows it expands 8.3 short names (RUNNER~1) the way Git reports the path
    assert.equal(realpathSync.native(git(root, ['rev-parse', '--show-toplevel'], 'utf8').trim()), realpathSync.native(root));
    source = git(root, ['rev-parse', 'HEAD'], 'utf8').trim();
    sourceTree = git(root, ['rev-parse', 'HEAD^{tree}'], 'utf8').trim();
    dirty = Boolean(git(root, ['status', '--porcelain', '--untracked-files=all'], 'utf8').trim());
    assert.match(source, /^[a-f0-9]{40}$/u);
    assert.match(sourceTree, /^[a-f0-9]{40}$/u);
  } catch (cause) {
    if (!development) throw new Error('Release qualification requires the Contrib Git checkout root', { cause });
    return { repository: 'werg/tendriller-contrib', source: null, sourceTree: null, dirty: true };
  }
  if (!development) assert.equal(dirty, false, 'Release qualification requires a clean Contrib checkout; keep --output outside the checkout');
  return { repository: 'werg/tendriller-contrib', source, sourceTree, dirty };
}

/** Bind the actual tested copies and policy files to that unchanged implementation commit. */
export function verifyContribSource(root, captured, payloads, options = {}) {
  const current = captureContribSource(root, options);
  assert.equal(current.source, captured.source, 'Contrib source changed during qualification');
  assert.equal(current.sourceTree, captured.sourceTree, 'Contrib source tree changed during qualification');
  const dirty = captured.dirty || current.dirty;
  const files = Object.fromEntries(payloads);
  assert.equal(Object.keys(files).length, payloads.length, 'Contrib payload paths must be unique');
  for (const [path, expected] of payloads) {
    assert.ok(typeof path === 'string' && !path.includes('\\') && path.split('/').every(part => part && part !== '.' && part !== '..'), 'Contrib payload path must be relative and canonical');
    assert.match(expected, /^[a-f0-9]{64}$/u);
    if (!dirty && captured.source !== null) {
      const actual = createHash('sha256').update(git(root, ['show', captured.source + ':' + path])).digest('hex');
      assert.equal(actual, expected, 'Tested Contrib payload differs from the implementation commit: ' + path);
    }
  }
  return { ...current, dirty, files };
}

/** Bind every supplied Tendriller archive to one observed build composition. */
export function verifyPackedComposition(proof, packages, { development = false } = {}) {
  if (packages.length === 0) {
    assert.equal(proof, null, 'A composition requires a supplied Tendriller package');
    return null;
  }
  if (proof === null) {
    assert.ok(development, 'Release qualification with --sdk or --kit requires --composition /exact/dist/provenance.json');
    return null;
  }
  assert.equal(proof.repository, 'werg/tendriller');
  assert.match(proof.source, /^[a-f0-9]{40}$/u);
  assert.match(proof.sourceTree, /^[a-f0-9]{40}$/u);
  assert.equal(typeof proof.dirty, 'boolean');
  if (!development) assert.equal(proof.dirty, false, 'Release qualification requires a clean Tendriller composition');
  assert.ok(Array.isArray(proof.artifacts), 'Composition artifacts must be an array');
  for (const { name, sha256, manifest } of packages) {
    const matches = proof.artifacts.filter(artifact => artifact.name === name);
    assert.equal(matches.length, 1, 'Composition must name exactly one ' + name + ' artifact');
    const artifact = matches[0];
    assert.equal(artifact.sha256, sha256, name + ' archive differs from the composition');
    assert.equal(manifest.name, name);
    assert.equal(manifest.version, artifact.version, name + ' package version differs from the composition');
    assert.equal(manifest.tendriller?.sourceCommit, proof.source, name + ' source differs from the composition');
  }
  return { repository: proof.repository, source: proof.source, sourceTree: proof.sourceTree, dirty: proof.dirty };
}
