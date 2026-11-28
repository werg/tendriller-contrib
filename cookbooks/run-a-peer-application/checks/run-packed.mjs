import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { artifact: { type: 'string' }, sdk: { type: 'string' }, output: { type: 'string' } } });
assert.ok(values.artifact && values.output, 'Supply --artifact /exact/chronolog-peer-session.tgz --output /new/directory');
const output = resolve(values.output);
const archive = join(output, 'session.tgz');
const sdk = values.sdk === undefined ? null : join(output, 'sdk.tgz');
const digest = async path => createHash('sha256').update(await readFile(path)).digest('hex');
await mkdir(output);
await copyFile(resolve(values.artifact), archive);
if (sdk !== null) await copyFile(resolve(values.sdk), sdk);
const archiveSha256 = await digest(archive);
const sdkSha256 = sdk === null ? null : await digest(sdk);
await writeFile(join(output, 'package.json'), '{"name":"packed-peer-cookbook","private":true,"type":"module"}\n');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', archive, ...(sdk === null ? [] : [sdk])], { cwd: output, stdio: 'inherit' });
const installed = join(output, 'node_modules/@chronolog/peer-session');
const provenance = JSON.parse(await readFile(join(installed, 'provenance.json'), 'utf8'));
assert.equal(provenance.format, 'chronolog-peer-session-package/v2');
assert.equal(provenance.repository, 'werg/chronolog');
assert.equal(provenance.dirty, false);
assert.match(provenance.source, /^[a-f0-9]{40}$/u);
assert.match(provenance.sourceTree, /^[a-f0-9]{40}$/u);
assert.ok(Object.hasOwn(provenance.sha256, 'wasm/sqlite-cas.wasm'));
for (const [name, expected] of Object.entries(provenance.sha256)) {
  const file = resolve(installed, name);
  assert.ok(file.startsWith(installed + sep), 'Package hash path escapes the installed package');
  assert.equal(await digest(file), expected, name);
}
const files = [
  ['./peer-consumer.mjs', 'peer-consumer.mjs'],
  ['../snippets/peer-conversation.mjs', 'peer-conversation.mjs'],
  ['../snippets/peer-task-board.mjs', 'peer-task-board.mjs'],
];
if (sdk !== null) files.push(['../../coordinate-participants/checks/packed-collaboration.mjs', 'packed-collaboration.mjs']);
for (const [source, name] of files) await copyFile(new URL(source, import.meta.url), join(output, name));

const run = entry => JSON.parse(execFileSync(process.execPath, [join(output, entry), output], {
  cwd: output, encoding: 'utf8', timeout: 120_000,
}));
const report = {
  format: 'contrib-packed-peer/v1',
  source: provenance.source, sourceTree: provenance.sourceTree, archiveSha256,
  dependencyLockSha256: await digest(join(output, 'package-lock.json')),
  fixtures: Object.fromEntries(await Promise.all(files.map(async ([, name]) => [name, await digest(join(output, name))]))),
  result: run('peer-consumer.mjs'),
  ...(sdk === null ? {} : { sdkSha256, collaboration: run('packed-collaboration.mjs') }),
};
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
