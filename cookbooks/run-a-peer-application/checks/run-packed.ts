import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    artifact: { type: 'string' },
    sdk: { type: 'string' },
    kit: { type: 'string' },
    'os-image': { type: 'string' },
    browser: { type: 'string' },
    output: { type: 'string' },
  },
});
assert.ok(values.artifact && values.output, 'Supply --artifact /exact/chronolog-peer-session.tgz (or @chronolog/peer-session@version) --output /new/directory');
const output = resolve(values.output);
assert.ok(
  values.kit === undefined || (values.sdk !== undefined && values['os-image'] !== undefined && values.browser !== undefined),
  '--kit requires the matching --sdk, --os-image and --browser archives',
);
await mkdir(output);
const installSpecs: string[] = [];
for (const [name, spec] of [
  ['session', values.artifact],
  ['sdk', values.sdk],
  ['kit', values.kit],
  ['os-image', values['os-image']],
  ['browser', values.browser],
] as const) {
  if (spec === undefined) continue;
  if (spec.endsWith('.tgz') || existsSync(resolve(spec))) {
    await copyFile(resolve(spec), join(output, name + '.tgz'));
    installSpecs.push(join(output, name + '.tgz'));
  } else {
    installSpecs.push(spec);
  }
}
await writeFile(join(output, 'package.json'), '{"name":"packed-peer-cookbook","private":true,"type":"module"}\n');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', ...installSpecs], { cwd: output, stdio: 'inherit' });
const files: [source: string, name: string][] = [
  ['./log-peer-consumer.ts', 'peer-consumer.ts'],
  ['../snippets/peer-conversation.ts', 'peer-conversation.ts'],
  ['../snippets/peer-task-board.ts', 'peer-task-board.ts'],
];
if (values.kit !== undefined) {
  files.push(['./log-template-consumer.ts', 'template-consumer.ts']);
  files.push(['../../build-with-wasm-os/checks/os-consumer.ts', 'os-consumer.ts']);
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
const run = (entry: string, args: string[] = []): unknown => JSON.parse(execFileSync(process.execPath, [join(output, entry), output, ...args], {
  cwd: output, encoding: 'utf8', timeout: 120_000,
}));
const result = run('peer-consumer.ts');
const templates = values.kit === undefined ? null : run('template-consumer.ts');
const wasmOs = values.kit === undefined ? null : run('os-consumer.ts');
const report = {
  runtime: { node: process.versions.node, openssl: process.versions.openssl, platform: process.platform, arch: process.arch },
  result,
  ...(values.kit === undefined ? {} : { templates, wasmOs }),
};
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
