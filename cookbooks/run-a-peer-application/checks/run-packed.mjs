import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { artifact: { type: 'string' }, sdk: { type: 'string' }, kit: { type: 'string' },
  'os-image': { type: 'string' }, output: { type: 'string' } } });
assert.ok(values.artifact && values.output, 'Supply --artifact /exact/chronolog-peer-session.tgz --output /new/directory');
const output = resolve(values.output);
assert.ok(values.kit === undefined || (values.sdk !== undefined && values['os-image'] !== undefined),
  '--kit requires the matching --sdk and --os-image archives');
await mkdir(output);
const archives = [];
for (const [name, path] of /** @type {const} */ ([['session', values.artifact], ['sdk', values.sdk], ['kit', values.kit], ['os-image', values['os-image']]])) {
  if (path === undefined) continue;
  await copyFile(resolve(path), join(output, name + '.tgz'));
  archives.push(join(output, name + '.tgz'));
}
await writeFile(join(output, 'package.json'), '{"name":"packed-peer-cookbook","private":true,"type":"module"}\n');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', ...archives], { cwd: output, stdio: 'inherit' });
/** @type {[source: string, name: string][]} */
const files = [
  ['./log-peer-consumer.mjs', 'peer-consumer.mjs'],
  ['../snippets/peer-conversation.mjs', 'peer-conversation.mjs'],
  ['../snippets/peer-task-board.mjs', 'peer-task-board.mjs'],
];
if (values.kit !== undefined) {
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
const run = (/** @type {string} */ entry, /** @type {string[]} */ args = []) => JSON.parse(execFileSync(process.execPath, [join(output, entry), output, ...args], {
  cwd: output, encoding: 'utf8', timeout: 120_000,
}));
const result = run('peer-consumer.mjs');
const templates = values.kit === undefined ? null : run('template-consumer.mjs');
const wasmOs = values.kit === undefined ? null : run('os-consumer.mjs');
const report = {
  runtime: { node: process.versions.node, openssl: process.versions.openssl, platform: process.platform, arch: process.arch },
  result,
  ...(values.kit === undefined ? {} : { templates, wasmOs }),
};
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
