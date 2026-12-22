import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureContribSource, verifyContribSource, verifyPackedComposition } from './packed-composition.mjs';

const { values } = parseArgs({ options: { artifact: { type: 'string' }, sdk: { type: 'string' }, kit: { type: 'string' }, composition: { type: 'string' }, output: { type: 'string' }, development: { type: 'boolean', default: false },
  'os-image': { type: 'string' }, 'os-image-sha256': { type: 'string' },
} });
assert.ok(values.artifact && values.output, 'Supply --artifact /exact/chronolog-peer-session.tgz --output /new/directory');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const sourceOptions = { development: values.development };
const capturedSource = captureContribSource(root, sourceOptions);
const output = resolve(values.output);
const outputRelative = relative(root, output);
if (!values.development) assert.ok(outputRelative.startsWith('..' + sep) || isAbsolute(outputRelative), 'Keep release --output outside the Contrib checkout');
const archive = join(output, 'session.tgz');
const sdk = values.sdk === undefined ? null : join(output, 'sdk.tgz');
const kit = values.kit === undefined ? null : join(output, 'kit.tgz');
const image = values['os-image'] === undefined ? null : join(output, 'os-image.tgz');
if (kit !== null) assert.ok(image, 'The Wasm OS check requires the pinned --os-image archive');
if (image !== null) assert.match(values['os-image-sha256'] ?? '', /^[a-f0-9]{64}$/u);
assert.ok(kit === null || sdk !== null, '--kit requires the matching --sdk archive');
assert.ok(values.composition === undefined || sdk !== null, '--composition requires --sdk');
assert.ok(values.development || sdk === null || values.composition !== undefined, 'Release qualification with --sdk requires --composition /exact/dist/provenance.json');
const compositionFile = values.composition === undefined ? null : join(output, 'composition.json');
const digest = async (/** @type {string | URL} */ path) => createHash('sha256').update(await readFile(path)).digest('hex');
const policyNames = ['run-packed.mjs', 'packed-composition.mjs'];
const qualificationPolicy = Object.fromEntries(await Promise.all(policyNames.map(async name => [name, await digest(new URL(name, import.meta.url))])));
await mkdir(output);
await copyFile(resolve(values.artifact), archive);
if (values.sdk !== undefined) await copyFile(resolve(values.sdk), join(output, 'sdk.tgz'));
if (values.kit !== undefined) await copyFile(resolve(values.kit), join(output, 'kit.tgz'));
if (values['os-image'] !== undefined && image !== null) {
  await copyFile(resolve(values['os-image']), image);
  assert.equal(await digest(image), values['os-image-sha256'], 'OS image must match the pinned upstream hash');
}
if (values.composition !== undefined) await copyFile(resolve(values.composition), join(output, 'composition.json'));
const archiveSha256 = await digest(archive);
const sdkSha256 = sdk === null ? null : await digest(sdk);
const kitSha256 = kit === null ? null : await digest(kit);
await writeFile(join(output, 'package.json'), '{"name":"packed-peer-cookbook","private":true,"type":"module"}\n');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', archive, ...[sdk, kit, image].filter(path => path !== null)], { cwd: output, stdio: 'inherit' });
const installed = join(output, 'node_modules/@chronolog/peer-session');
const provenance = JSON.parse(await readFile(join(installed, 'provenance.json'), 'utf8'));
assert.equal(provenance.format, 'chronolog-peer-session-package/v3');
assert.equal(provenance.repository, 'werg/chronolog');
if (!values.development) assert.equal(provenance.dirty, false, 'Release qualification requires a clean SDK archive; use --development for an explicitly unqualified behavioral check');
assert.match(provenance.source, /^[a-f0-9]{40}$/u);
assert.match(provenance.sourceTree, /^[a-f0-9]{40}$/u);
assert.ok(Object.hasOwn(provenance.sha256, 'wasm/sqlite-cas.wasm'));
for (const [name, expected] of Object.entries(provenance.sha256)) {
  const file = resolve(installed, name);
  assert.ok(file.startsWith(installed + sep), 'Package hash path escapes the installed package');
  assert.equal(await digest(file), expected, name);
}
const suppliedPackages = [];
for (const [name, sha256] of /** @type {[string, string | null][]} */ ([['@tendriller/core', sdkSha256], ['@tendriller/kit', kitSha256]])) {
  if (sha256 !== null) suppliedPackages.push({ name, sha256, manifest: JSON.parse(await readFile(join(output, 'node_modules', name, 'package.json'), 'utf8')) });
}
const composition = verifyPackedComposition(compositionFile === null ? null : JSON.parse(await readFile(compositionFile, 'utf8')), suppliedPackages, { development: values.development });
/** @type {[source: string, name: string][]} */
const files = [
  ['./log-peer-consumer.mjs', 'peer-consumer.mjs'],
  ['../snippets/peer-conversation.mjs', 'peer-conversation.mjs'],
  ['../snippets/peer-task-board.mjs', 'peer-task-board.mjs'],
];
if (kit !== null) {
  files.push(['./log-template-consumer.mjs', 'template-consumer.mjs']);
  files.push(['../../build-with-wasm-os/checks/os-consumer.mjs', 'os-consumer.mjs']);
  for (const name of ['inventory', 'decision-log', 'habit-tracker', 'knowledge', 'call']) {
    const directory = new URL('../../../templates/' + name + '/', import.meta.url);
    for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = relative(fileURLToPath(directory), join(entry.parentPath, entry.name)).split(sep).join('/');
      files.push([new URL(file, directory).href, 'templates/' + name + '/' + file]);
    }
  }
}
for (const [source, name] of files) {
  await mkdir(dirname(join(output, name)), { recursive: true });
  await copyFile(new URL(source, import.meta.url), join(output, name));
}
const fixtures = Object.fromEntries(await Promise.all(files.map(async ([, name]) => [name, await digest(join(output, name))])));

const run = (/** @type {string} */ entry, /** @type {string[]} */ args = []) => JSON.parse(execFileSync(process.execPath, [join(output, entry), output, ...args], {
  cwd: output, encoding: 'utf8', timeout: 120_000,
}));
const result = run('peer-consumer.mjs');
const templates = kit === null ? null : run('template-consumer.mjs');
const wasmOs = kit === null ? null : run('os-consumer.mjs');
for (const [, name] of files) assert.equal(await digest(join(output, name)), fixtures[name], 'Tested fixture changed during qualification: ' + name);
for (const name of policyNames) assert.equal(await digest(new URL(name, import.meta.url)), qualificationPolicy[name], 'Qualification policy changed during execution: ' + name);
const sourcePath = (/** @type {string} */ source) => relative(root, fileURLToPath(new URL(source, import.meta.url))).split(sep).join('/');
const contrib = verifyContribSource(root, capturedSource, [
  ...files.map(([source, name]) => [sourcePath(source), fixtures[name]]),
  ...policyNames.map(name => [sourcePath(name), qualificationPolicy[name]]),
], sourceOptions);
const report = {
  format: 'contrib-packed-peer/v4',
  runtime: { node: process.versions.node, openssl: process.versions.openssl, platform: process.platform, arch: process.arch },
  qualified: !values.development && contrib.dirty === false && provenance.dirty === false && (sdk === null || composition?.dirty === false),
  mode: values.development ? 'development' : 'release',
  consumer: 'log-service',
  contrib,
  sourceDirty: provenance.dirty,
  source: provenance.source, sourceTree: provenance.sourceTree, archiveSha256,
  ...(composition === null || compositionFile === null ? {} : { composition: { ...composition, sha256: await digest(compositionFile) } }),
  dependencyLockSha256: await digest(join(output, 'package-lock.json')),
  qualificationPolicy,
  fixtures,
  result,
  ...(sdk === null ? {} : { sdkSha256 }),
  ...(image === null ? {} : { osImageSha256: values['os-image-sha256'] }),
  ...(kit === null ? {} : { kitSha256, templates, wasmOs }),
};
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
