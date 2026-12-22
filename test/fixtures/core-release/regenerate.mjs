// Regenerates `dist/` beside this file from core's real release script.
//
//   node test/fixtures/core-release/regenerate.mjs [path/to/tendriller]
//
// Core's own composition test (`scripts/test/release-composition.test.mjs`) builds a tiny synthetic
// checkout and calls the real `prepareRelease()` from `scripts/release-composition.mjs` on it. This
// script loads that test's `fixture()` builder (everything before its first `test(`) from the sibling
// checkout, runs `prepare()`, and keeps the manifest, the composition and the archives the composition
// binds, byte for byte. Nothing here writes a manifest or composition; both are core's own output.
// The archives are a few hundred bytes each, so the fixture stays small enough to commit.
//
// The output is not reproducible (it carries the synthetic checkout's commit ids): regenerate it
// when core changes its composition layout, and commit the result with the core commit named in
// README.md. The consumer test's drift check (test/release-selection.test.mjs) fails when the
// profiles core emits no longer equal the ones this repository accepts.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const core = resolve(process.argv[2] ?? join(here, '../../../../tendriller'));
const testDir = join(core, 'scripts/test');
const source = readFileSync(join(testDir, 'release-composition.test.mjs'), 'utf8');
const preamble = source.slice(0, source.indexOf('\ntest('));
if (preamble.length === 0 || !/function fixture\(/u.test(preamble)) throw Error(`No fixture() builder found in ${testDir}/release-composition.test.mjs`);

const scratch = mkdtempSync(join(tmpdir(), 'core-release-fixture-'));
/** @type {(() => void)[]} */
const cleanups = [];
try {
  // The builder's relative imports and `import.meta.dirname` are relative to core's test directory.
  const builder = join(scratch, 'builder.mjs');
  writeFileSync(builder, preamble
    .replace(/from '(\.{1,2}\/[^']+)'/gu, (_, specifier) => `from '${pathToFileURL(resolve(testDir, specifier)).href}'`)
    .replaceAll('import.meta.dirname', JSON.stringify(testDir)) + '\nexport { fixture };\n');
  const { fixture } = await import(pathToFileURL(builder).href);
  const built = fixture({ after: (/** @type {() => void} */ cleanup) => cleanups.push(cleanup) });
  const manifest = built.prepare();
  const dist = join(built.root, 'dist'), target = join(here, 'dist');
  const composition = JSON.parse(readFileSync(join(dist, manifest.composition.file), 'utf8'));
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target);
  for (const name of [manifest.composition.file, 'manifest.json', ...composition.components.map((/** @type {{ file: string }} */ item) => item.file)])
    copyFileSync(join(dist, name), join(target, name));
  console.log(`Wrote ${composition.components.length} archives, manifest.json and ${manifest.composition.file} to ${target}`);
} finally {
  for (const cleanup of cleanups) cleanup();
  rmSync(scratch, { recursive: true, force: true });
}
