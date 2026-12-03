import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { artifact: { type: 'string' }, fixtures: { type: 'string' }, output: { type: 'string' } } });
assert.ok(values.artifact && values.fixtures && values.output,
  'Supply --artifact /exact/session.tgz --fixtures /exact/proofs/device-registry/fixtures --output /new/directory');
const output = resolve(values.output), archive = join(output, 'session.tgz');
const digest = async path => createHash('sha256').update(await readFile(path)).digest('hex');
await mkdir(output);
await copyFile(resolve(values.artifact), archive);
await writeFile(join(output, 'package.json'), '{"name":"packed-device-proof-cookbook","private":true,"type":"module"}\n');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', archive], { cwd: output, stdio: 'inherit' });
const installed = join(output, 'node_modules/@chronolog/peer-session');
const provenance = JSON.parse(await readFile(join(installed, 'provenance.json'), 'utf8'));
assert.equal(provenance.format, 'chronolog-peer-session-package/v2');
assert.equal(provenance.repository, 'werg/chronolog');
assert.equal(provenance.dirty, false);
assert.match(provenance.source, /^[a-f0-9]{40}$/u);
assert.match(provenance.sourceTree, /^[a-f0-9]{40}$/u);
for (const name of ['wasm/device-registry-verifier.wasm', 'wasm/device-registry-verifier-metered.wasm'])
  assert.ok(Object.hasOwn(provenance.sha256, name), `Missing pinned package asset: ${name}`);
for (const [name, expected] of Object.entries(provenance.sha256)) {
  const file = resolve(installed, name);
  assert.ok(file.startsWith(installed + sep), 'Package hash path escapes the installed package');
  assert.equal(await digest(file), expected, name);
}
const fixtureHashes = {};
for (const name of ['projection', 'admission']) {
  const target = join(output, 'fixtures', name);
  await mkdir(target, { recursive: true });
  const source = resolve(values.fixtures, name === 'projection' ? '.' : 'admission');
  for (const file of ['receipt.bin', 'journal.json', 'unresolved-receipt.bin', 'expected.json']) {
    await copyFile(join(source, file), join(target, file));
    fixtureHashes[`${name}/${file}`] = await digest(join(target, file));
  }
}
const consumer = join(output, 'proof-consumer.mjs');
await copyFile(new URL('./proof-consumer.mjs', import.meta.url), consumer);
const result = JSON.parse(execFileSync(process.execPath, [consumer, output], { cwd: output, encoding: 'utf8', timeout: 120_000 }));
const report = { format: 'contrib-packed-device-proof/v1', source: provenance.source, sourceTree: provenance.sourceTree,
  archiveSha256: await digest(archive), dependencyLockSha256: await digest(join(output, 'package-lock.json')),
  consumerSha256: await digest(consumer), fixtures: fixtureHashes, result };
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
