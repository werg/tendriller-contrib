import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { selectRelease, inspectRelease, profileBytes, ReleaseSelectionError, CURRENT_PROFILES, COMPOSITION_ROLES, SELECTED_ROLES } from '../distribution/release-selection.mjs';

// The release under test is core's own output: `scripts/release-composition.mjs` `prepareRelease()`
// run over core's synthetic composition checkout, kept byte for byte (see fixtures/core-release/README.md).
const FIXTURE = fileURLToPath(new URL('./fixtures/core-release/dist/', import.meta.url));
const sha = (/** @type {string} */ bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (/** @type {string} */ path) => JSON.parse(readFileSync(path, 'utf8'));
const issued = readJson(join(FIXTURE, 'composition.json'));
const VERSION = issued.version, KERNEL = issued.chronolog.session.source;
const files = Object.fromEntries(issued.components.map((/** @type {import('../distribution/release-selection.mjs').Component} */ item) => [item.role, item.file]));

// A copy of core's release directory; `mutate` edits the documents before the composition id is sealed again.
/** @typedef {import('../distribution/release-selection.mjs').CompositionBody} CompositionBody
 * @typedef {import('../distribution/release-selection.mjs').ReleaseManifest} ReleaseManifest
 * @typedef {{ body: CompositionBody, manifest: ReleaseManifest, dir: string }} Documents */

/** @template T @param {T | undefined} value @returns {T} */
const must = value => { assert(value !== undefined, 'the fixture lacks that record'); return value; };

/** @param {(documents: Documents) => void} [mutate] */
function release(mutate = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'release-selection-'));
  cpSync(FIXTURE, dir, { recursive: true });
  const { id: _, ...body } = readJson(join(dir, 'composition.json'));
  const manifest = readJson(join(dir, 'manifest.json'));
  mutate({ body, manifest, dir });
  const id = sha(JSON.stringify(body));
  manifest.composition = { ...manifest.composition, id };
  writeFileSync(join(dir, 'composition.json'), JSON.stringify({ ...body, id }));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}
const expectCode = (/** @type {string} */ dir, /** @type {string} */ code) => assert.throws(() => selectRelease(dir), error => error instanceof ReleaseSelectionError && error.code === code, code);
const cleanup = (/** @type {string} */ dir) => rmSync(dir, { recursive: true, force: true });
// The old layout: an authority archive bound into the composition, its sources and both profiles.
const withAuthority = (/** @type {Pick<Documents, 'body' | 'manifest'>} */ { body, manifest }) => {
  const file = `chronolog-authority-${KERNEL}.tgz`, record = { role: 'authority', file, sha256: 'a'.repeat(64), size: 1 };
  body.chronolog.authority = { ...body.chronolog.session };
  body.components.push(record);
  manifest.artifacts.push({ ...record, url: `https://github.com/werg/tendriller/releases/download/source-${manifest.source_commit}/${file}` });
};

test('the release core emits, unmodified, selects exact, hash-verified archives and profile totals', () => {
  const selected = selectRelease(FIXTURE);
  assert.deepEqual(Object.keys(selected.components), SELECTED_ROLES);
  assert.equal(selected.version, VERSION);
  assert.equal(selected.compositionId, issued.id);
  assert.equal(selected.source.chronolog.source, KERNEL);
  assert.deepEqual(selected.profiles, issued.profiles);
  const total = (/** @type {string[]} */ packages) => packages.reduce((n, role) => n + selected.components[role].size, 0);
  assert.equal(profileBytes(selected, 'events'), total(['sdk', 'kit', 'tools', 'session']));
  assert.equal(profileBytes(selected, 'sql'), profileBytes(selected, 'events'));
  assert.equal(inspectRelease(FIXTURE).status, 'verified');
});

test('the fixture is the layout core emits: one Chronolog session, no authority, exactly the composition roles', () => {
  const manifest = readJson(join(FIXTURE, 'manifest.json'));
  assert.deepEqual(Object.keys(issued.chronolog), ['session']);
  assert.deepEqual(issued.components.map((/** @type {{ role: string }} */ item) => item.role), COMPOSITION_ROLES);
  assert.deepEqual(issued.profiles, CURRENT_PROFILES);
  assert.ok(!JSON.stringify(issued).includes('authority') && !JSON.stringify(manifest).includes('authority'));
  // Sealing the unmodified documents again reproduces core's own composition id.
  const dir = release();
  try { assert.equal(readJson(join(dir, 'composition.json')).id, issued.id); } finally { cleanup(dir); }
});

// Core's release script is the source of the profiles; the fixture only proves they were once the same.
const CORE_SCRIPT = fileURLToPath(new URL('../../tendriller/scripts/release-composition.mjs', import.meta.url));
test('the accepted profiles are the ones the sibling core checkout emits', { skip: existsSync(CORE_SCRIPT) ? false : 'no sibling Tendriller checkout at ../tendriller' }, async () => {
  const { FIRST_APP_PROFILES } = await import(pathToFileURL(CORE_SCRIPT).href);
  assert.deepEqual(CURRENT_PROFILES, FIRST_APP_PROFILES);
  for (const { packages } of Object.values(FIRST_APP_PROFILES)) for (const role of packages) assert.ok(SELECTED_ROLES.includes(role), role);
});

test('selection is by exact name, so obsolete or extra archives never participate', () => {
  const dir = release();
  try {
    for (const name of ['chronolog-peer-generation-control-deadbeef.tgz', 'chronolog-peer-session-deadbeef.tgz', `tendriller-sdk-0.3.0-rc.17.tgz`,
      `chronolog-peer-session-${'f'.repeat(40)}.tgz`, `tendriller-tools-${VERSION}-old.tgz`]) writeFileSync(join(dir, name), 'stale');
    const selected = selectRelease(dir);
    assert.equal(selected.components.sdk.file, files.sdk);
    assert.equal(selected.components.session.file, files.session);
  } finally { cleanup(dir); }
});

test('the version is read from the release, never hardcoded', () => {
  const next = '9.8.7-rc.1';
  const dir = release(({ body, manifest, dir: directory }) => {
    body.version = manifest.version = next;
    for (const item of [...body.components, ...manifest.artifacts]) {
      if (!item.file.endsWith(`-${VERSION}.tgz`)) continue;
      const renamed = item.file.replace(`-${VERSION}.tgz`, `-${next}.tgz`);
      if (existsSync(join(directory, item.file))) renameSync(join(directory, item.file), join(directory, renamed));
      if (item.url) item.url = item.url.replace(item.file, renamed);
      item.file = renamed;
    }
  });
  try {
    const selected = selectRelease(dir);
    assert.equal(selected.version, next);
    assert.equal(selected.components.tools.file, `tendriller-tools-${next}.tgz`);
  } finally { cleanup(dir); }
});

test('a duplicated or missing role is ambiguous and rejected', () => {
  for (const mutate of /** @type {((documents: Documents) => unknown)[]} */ ([
    ({ manifest }) => manifest.artifacts.push({ ...must(manifest.artifacts.find(item => item.role === 'sdk')) }),
    ({ body }) => body.components.push({ ...must(body.components.find(item => item.role === 'session')) }),
    ({ body }) => { body.components = body.components.filter(item => item.role !== 'session'); },
    ({ body }) => { body.components = body.components.filter(item => item.role !== 'engine'); },
    ({ manifest }) => { manifest.artifacts = manifest.artifacts.filter(item => item.role !== 'kit'); },
  ])) { const dir = release(mutate); try { expectCode(dir, 'ROLE_AMBIGUOUS'); } finally { cleanup(dir); } }
});

test('a composition with an extra role is refused, the retired authority included', () => {
  for (const role of ['authority', 'control']) {
    const dir = release(({ body }) => body.components.push({ role, file: `chronolog-${role}-${KERNEL}.tgz`, sha256: 'a'.repeat(64), size: 1 }));
    try { expectCode(dir, 'ROLE_UNEXPECTED'); assert.equal(inspectRelease(dir).code, 'ROLE_UNEXPECTED'); } finally { cleanup(dir); }
  }
});

test('the old composition layout is refused as a whole, with no compatibility path', () => {
  // An authority source, archive and profile package beside the session, as core shipped before 35a097a7.
  const dir = release(({ body, manifest }) => {
    withAuthority({ body, manifest });
    for (const profile of Object.values(body.profiles)) profile.packages = ['sdk', 'kit', 'tools', 'authority', 'session'];
  });
  try { expectCode(dir, 'SOURCE_UNEXPECTED'); assert.equal(inspectRelease(dir).status, 'blocked'); } finally { cleanup(dir); }
  // Each part of it is refused on its own, too.
  const sourceOnly = release(({ body }) => { body.chronolog.authority = { ...body.chronolog.session }; });
  try { expectCode(sourceOnly, 'SOURCE_UNEXPECTED'); } finally { cleanup(sourceOnly); }
});

test('changed, truncated or missing archive bytes are rejected', () => {
  let dir = release();
  try { writeFileSync(join(dir, files.tools), 'tampered'); expectCode(dir, 'ARCHIVE_DIGEST'); } finally { cleanup(dir); }
  dir = release(({ dir: d }) => rmSync(join(d, files.runtime)));
  try { expectCode(dir, 'ARCHIVE_MISSING'); } finally { cleanup(dir); }
});

test('manifest and composition must agree on every selected archive', () => {
  const dir = release(({ manifest }) => { must(manifest.artifacts.find(item => item.role === 'sdk')).sha256 = '0'.repeat(64); });
  try { expectCode(dir, 'ROLE_RECORD'); } finally { cleanup(dir); }
});

test('dirty or mixed sources and non-current profiles are rejected', () => {
  let dir = release(({ body }) => { body.chronolog.session.dirty = true; });
  try { expectCode(dir, 'SOURCE_NOT_CLEAN'); } finally { cleanup(dir); }
  // The session archive is named for the Chronolog source it was built from.
  dir = release(({ body }) => { body.chronolog.session = { ...body.chronolog.session, source: 'f'.repeat(40) }; });
  try { expectCode(dir, 'ROLE_FILE'); } finally { cleanup(dir); }
  for (const packages of [['sdk', 'kit', 'tools', 'authority', 'session'], ['sdk', 'kit', 'tools', 'session', 'control'], ['sdk', 'kit', 'tools']]) {
    dir = release(({ body }) => { body.profiles = { events: { session: 'session', packages }, sql: body.profiles.sql }; });
    try { expectCode(dir, 'PROFILES'); } finally { cleanup(dir); }
  }
  dir = release(({ body }) => { body.core.source = 'f'.repeat(40); });
  try { expectCode(dir, 'SOURCE_MISMATCH'); } finally { cleanup(dir); }
});

test('a tampered composition document fails its identity', () => {
  const dir = release();
  try {
    const path = join(dir, 'composition.json'), value = JSON.parse(readFileSync(path, 'utf8'));
    value.contract = 4; writeFileSync(path, JSON.stringify(value));
    expectCode(dir, 'COMPOSITION_IDENTITY');
  } finally { cleanup(dir); }
});

test('malformed document shapes and incomplete source chains are blocked without crashing', () => {
  for (const document of [null, [], false, 'manifest']) {
    const dir = release();
    try {
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(document));
      assert.equal(inspectRelease(dir).status, 'blocked');
      expectCode(dir, 'MANIFEST_FORMAT');
    } finally { cleanup(dir); }
  }
  // Each of these gives a document a shape its type forbids.
  /** @type {[(documents: Documents) => void, string][]} */
  const broken = [
    [({ body }) => { Reflect.deleteProperty(body.chronolog, 'session'); }, 'SOURCE_NOT_CLEAN'],
    [({ body }) => { Object.assign(body, { components: {} }); }, 'ROLE_RECORD'],
    [({ manifest }) => { Object.assign(manifest, { artifacts: {} }); }, 'ROLE_RECORD'],
    [({ body }) => { Object.assign(body, { components: [null] }); }, 'ROLE_AMBIGUOUS'],
  ];
  for (const [mutate, code] of broken) {
    const dir = release(mutate);
    try { expectCode(dir, code); assert.equal(inspectRelease(dir).status, 'blocked'); }
    finally { cleanup(dir); }
  }
  assert.equal(inspectRelease(/** @type {string} */ (/** @type {unknown} */ (null))).status, 'blocked');
});

test('an absent or blocked release is reported, not hidden or passed', () => {
  const empty = mkdtempSync(join(tmpdir(), 'release-selection-empty-'));
  try {
    assert.equal(inspectRelease(join(empty, 'dist')).status, 'absent');
    mkdirSync(join(empty, 'dist'));
    assert.equal(inspectRelease(join(empty, 'dist')).status, 'absent');
    writeFileSync(join(empty, 'dist/manifest.json'), '{"format":"old-release"}');
    const blocked = inspectRelease(join(empty, 'dist'));
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.code, 'MANIFEST_FORMAT');
  } finally { cleanup(empty); }
});
