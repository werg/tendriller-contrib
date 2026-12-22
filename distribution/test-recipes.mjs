// Run the executable evidence against the same immutable trees as the reading pointers.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { readTemplates } from './templates.mjs';

const root = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({ options: { 'upstream-root': { type: 'string' } }, allowPositionals: true });
const upstream = resolve(values['upstream-root'] ?? resolve(root, '..'));
/** @type {Record<string, string[]>} */
const cases = {
  'boot-and-reconnect-private-pages': ['privateBoot', 'reconnect'],
  'choose-page-governance': ['privateBoot', 'homeAccess', 'guestWrites'],
  'export-and-restore-work': ['historyRestore'],
  'publish-forkable-public-starters': ['forkWorker', 'forkBounds', 'desktopForks'],
  'remix-and-snapshot-apps': ['forkFamily', 'desktopForks', 'familyClaims'],
  'teams-and-cross-log-delegation': ['homeDelegation'],
  'upstream-templates-and-cross-log-updates': ['upgrades', 'publicUpstream'],
  'build-with-wasm-os': ['desktopOs'],
  'fork-workspaces-and-processes': ['desktopForks', 'forkWorker', 'forkBounds', 'forkFamily'],
  'govern-guests-and-derivations': ['guestWrites', 'guestProofs'],
  'run-mcp-agent-workflows': ['mcpServer', 'studioVfs'],
};
// Selected cases exclude upstream unit doubles where an integration case tests the live boundary.
/** @type {Record<string, { files: string[], pattern?: string, chronolog?: boolean, worker?: boolean, contrib?: boolean }>} */
const suites = {
  privateBoot: { files: ['scripts/test/log-page.test.mjs'], pattern: 'owner creates the page log|passkey unlock|paranoid mode' },
  reconnect: { chronolog: true, files: ['packages/peer-session/src/log-application.test.ts'] },
  homeAccess: { files: ['scripts/test/home-page-access.test.mjs'] },
  historyRestore: { chronolog: true, files: ['packages/peer-session/src/log-history.test.ts', 'packages/peer-session/src/log-restore.test.ts'] },
  forkWorker: { worker: true, files: ['server/test/page-forks.public.test.ts'] },
  forkBounds: { files: ['tools/cli/test/page-forks.test.mjs'] },
  desktopForks: { files: ['scripts/test/desktop-domain.test.mjs'], pattern: 'scratchpad faults in cold CAS|desktop state remix|carry public CAS' },
  forkFamily: { files: ['tools/cli/test/page-forks-family.test.mjs'] },
  familyClaims: { chronolog: true, files: ['packages/peer-session/src/log-application-derive.test.ts'] },
  homeDelegation: { files: ['scripts/test/home-delegation.test.mjs'] },
  upgrades: { files: ['scripts/test/upstream-upgrades.test.mjs', 'scripts/test/upstream-proof.test.mjs'] },
  publicUpstream: { files: ['scripts/test/log-page-copies.test.mjs'], pattern: 'public page is another page.s upstream' },
  desktopOs: { files: ['scripts/test/desktop-domain.test.mjs'], pattern: 'desktop native VFS|desktop chronolog-db|desktop signed mail' },
  guestWrites: { files: ['scripts/test/log-page-copies.test.mjs'], pattern: 'page access:|signed-in visitor of a write page' },
  guestProofs: { chronolog: true, files: ['packages/peer-session/src/log-guest-writes.test.ts', 'packages/verify/src/guest-write-budget.test.ts', 'packages/verify/src/derivation-deciders.test.ts'] },
  mcpServer: { worker: true, files: ['server/test/integration-oauth.public.test.ts'] },
  studioVfs: { files: ['tools/cli/test/studio-tools.test.mjs'], pattern: 'against a real chronolog/vfs reducer' },
};

const selection = positionals.length === 0 ? Object.keys(cases) : positionals;
for (const recipe of selection) assert.ok(Object.hasOwn(cases, recipe), `Unknown recipe: ${recipe}`);
const checks = [...new Set(selection.flatMap(recipe => cases[recipe]))];
const git = (/** @type {string} */ cwd, /** @type {string[]} */ ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const sources = new Set(checks.map(check => suites[check].chronolog ? 'chronolog' : 'tendriller'));
for (const repo of sources) {
  const path = resolve(upstream, repo);
  assert.equal(git(path, 'rev-parse', 'HEAD'), readFileSync(resolve(root, `${repo.toUpperCase()}_SOURCE`), 'utf8').trim(), `${repo}: use the pinned checkout`);
  assert.equal(git(path, 'status', '--porcelain'), '', `${repo}: use a clean checkout`);
}
if (sources.has('tendriller')) {
  const { loadTemplate, resolveParams } = await import(pathToFileURL(resolve(upstream, 'tendriller/tools/cli/lib/template-registry.mjs')).href);
  for (const { name, directory, manifest } of readTemplates(root)) {
    const template = await loadTemplate(root, name);
    assert.equal(template.codeDirectory, directory);
    assert.equal(template.manifest.version, manifest.version);
    assert(manifest.params, `${name}: template.json declares no params`);
    assert.equal(resolveParams(template).title, manifest.params.title.default);
    assert.throws(() => resolveParams(template, { title: 'x'.repeat(201) }), { code: 'template_param_invalid' });
  }
  console.log('Verified Contrib templates with the pinned CLI template loader');
}
const temp = mkdtempSync(resolve(tmpdir(), 'tendriller-recipes-'));
const scratch = [temp];
let total = 0;
try {
  for (const id of checks) {
    const { files, pattern, chronolog, worker, contrib } = suites[id];
    const cwd = resolve(upstream, chronolog ? 'chronolog' : 'tendriller');
    console.log(`Checking ${id}: ${files.join(', ')}`);
    // Resolve package imports against the pinned Tendriller node_modules, not this repo.
    const inputs = contrib ? files.map(path => {
      const directory = mkdtempSync(resolve(cwd, 'dist/.contrib-recipe-'));
      scratch.push(directory);
      const target = resolve(directory, 'recipe.test.mjs');
      copyFileSync(resolve(root, path), target);
      return target;
    }) : files;
    if (chronolog || worker) {
      const report = resolve(temp, `${id}.json`);
      execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run',
        ...(worker ? ['--config', 'server/vitest.public.config.ts'] : []), '--maxWorkers=2',
        '--reporter=json', '--outputFile', report, ...files], { cwd, stdio: 'inherit' });
      const result = JSON.parse(readFileSync(report, 'utf8'));
      assert.equal(result.numPassedTestSuites > 0, true, `${id}: no suites passed`);
      assert.equal(result.numPendingTests + result.numTodoTests, 0, `${id}: unexpected skips`);
      total += result.numPassedTests;
      console.log(`${result.numPassedTests} passed`);
    } else {
      const test = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap',
        ...(pattern ? ['--test-name-pattern', pattern] : []), ...inputs], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
      if (test.error) throw test.error;
      const output = test.stdout;
      console.log(output.trim());
      assert.equal(test.status, 0, `${id}: test process failed`);
      // With an unmatched filter, Node can report a passing file wrapper around an empty TAP plan.
      assert.doesNotMatch(output, /^\s*1\.\.0\s*$/mu, `${id}: empty test plan`);
      const passed = Number(output.match(/^# pass (\d+)$/mu)?.[1]);
      assert.ok(passed > 0, `${id}: no tests passed`);
      assert.match(output, /^# skipped 0$/mu, `${id}: unexpected skips`);
      assert.match(output, /^# todo 0$/mu, `${id}: unexpected todos`);
      total += passed;
    }
  }
} finally {
  for (const directory of scratch) rmSync(directory, { recursive: true, force: true });
}
console.log(`Checked ${selection.length} recipes with ${total} passing cases across ${checks.length} suites`);
