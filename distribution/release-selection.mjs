// Exact selection of the current Tendriller release composition for qualification
// telemetry. The release manifest and composition document, not a filename glob,
// name every archive; each selected archive is verified by size and SHA-256.
// Obsolete or extra files in the directory never participate in selection.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @typedef {{ role: string, file: string, size: number, sha256: string, url?: string }} Component
 * @typedef {{ repository: string, source: string, sourceTree: string, dirty: boolean }} SourceIdentity
 * @typedef {{ format: string, version: string, contract: number, runtime: string, core: SourceIdentity,
 *     chronolog: { session: SourceIdentity, authority?: SourceIdentity },
 *     profiles: Record<string, { session: string, packages: readonly string[] }>, components: Component[] }} CompositionBody
 * @typedef {{ format: string, version: string, contract: number, source_commit: string, source_tree: string, runtime: string,
 *     composition: { file: string, id: string }, artifacts: Component[] }} ReleaseManifest
 * @typedef {Readonly<{ version: string, contract: number, runtime: string, compositionId: string,
 *     source: Readonly<{ core: SourceIdentity, chronolog: SourceIdentity }>,
 *     components: Readonly<Record<string, Readonly<Component & { path: string }>>>,
 *     profiles: typeof CURRENT_PROFILES }>} SelectedRelease
 */

export class ReleaseSelectionError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(message); this.name = 'ReleaseSelectionError'; this.code = code; }
}

// The composition core emits (`scripts/release-composition.mjs`): one universal first-app kit of
// `sdk`, `kit`, `tools` and `session`; Chronolog contributes only its peer session. Core ships no
// `@chronolog/authority` archive, so a release that names one is not a current release.
/** Exactly the profiles a current release must bind (core's `FIRST_APP_PROFILES`). */
export const CURRENT_PROFILES = Object.freeze({
  events: Object.freeze({ session: 'session', packages: Object.freeze(['sdk', 'kit', 'tools', 'session']) }),
  sql: Object.freeze({ session: 'session', packages: Object.freeze(['sdk', 'kit', 'tools', 'session']) }),
});
/** Exactly the components core's composition binds, one archive each, and no others. */
export const COMPOSITION_ROLES = Object.freeze(['sdk', 'runtime', 'engine', 'tools', 'kit', 'session', 'starter']);
/** The archives this consumer verifies and measures: the profile packages and the runtime. */
export const SELECTED_ROLES = Object.freeze(['sdk', 'runtime', 'tools', 'session', 'kit']);

const SHA40 = /^[a-f0-9]{40}$/u, SHA64 = /^[a-f0-9]{64}$/u, SAFE_NAME = /^[A-Za-z0-9._-]+$/u;
const sha256 = (/** @type {string | Buffer} */ bytes) => createHash('sha256').update(bytes).digest('hex');
/** @type {(code: string, message: string) => never} */
const fail = (code, message) => { throw new ReleaseSelectionError(code, message); };
const sameJson = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);

/** @param {string} path @param {string} code @param {string} label */
function readJson(path, code, label) {
  if (!existsSync(path)) fail(code, `${label} is not present: ${path}`);
  const malformed = code.replace(/_MISSING$/u, '_FORMAT');
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(malformed, `${label} must be a JSON object: ${path}`);
    return value;
  } catch (error) {
    if (error instanceof ReleaseSelectionError) throw error;
    return fail(malformed, `${label} is unreadable or not valid JSON: ${path}`);
  }
}

/** @param {string} role @param {string} version @param {string} source */
function expectedFile(role, version, source) {
  if (['sdk', 'runtime', 'kit', 'tools'].includes(role)) return `tendriller-${role}-${version}.tgz`;
  return `chronolog-peer-session-${source}.tgz`;
}

/** @param {Partial<SourceIdentity> | undefined} identity @param {string} repository @param {string} label */
function cleanSource(identity, repository, label) {
  if (identity?.repository !== repository || !SHA40.test(identity.source ?? '') || !SHA40.test(identity.sourceTree ?? '') || identity.dirty !== false)
    fail('SOURCE_NOT_CLEAN', `${label} must identify a clean ${repository} source and tree.`);
}

/**
 * Select and verify one release directory (a core `dist/`). Throws
 * ReleaseSelectionError with a stable `code`; returns only fully verified facts.
 * @param {string} distDir
 * @returns {SelectedRelease}
 */
export function selectRelease(distDir) {
  /** @type {ReleaseManifest} unchecked until the checks below pass */
  const manifest = readJson(join(distDir, 'manifest.json'), 'MANIFEST_MISSING', 'Release manifest');
  if (manifest.format !== 'tendriller-core-release') fail('MANIFEST_FORMAT', 'Unsupported release manifest format.');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/u.test(manifest.version ?? '') || !Number.isSafeInteger(manifest.contract) ||
      !SHA40.test(manifest.source_commit ?? '') || !SHA40.test(manifest.source_tree ?? '') || !SHA64.test(manifest.runtime ?? ''))
    fail('MANIFEST_IDENTITY', 'The manifest must name its version, contract, exact source commit/tree and runtime.');
  const compositionFile = manifest.composition?.file;
  if (typeof compositionFile !== 'string' || !SAFE_NAME.test(compositionFile)) fail('COMPOSITION_REF', 'The manifest names no safe composition file.');
  /** @type {CompositionBody & { id: string }} unchecked until the checks below pass */
  const composition = readJson(join(distDir, compositionFile), 'COMPOSITION_MISSING', 'Release composition');
  const { id, ...body } = composition;
  if (composition.format !== 'tendriller-release-composition-v1' || id !== sha256(JSON.stringify(body)) || id !== manifest.composition.id ||
      composition.version !== manifest.version || composition.contract !== manifest.contract || composition.runtime !== manifest.runtime)
    fail('COMPOSITION_IDENTITY', 'The composition identity, version, contract and runtime must match the manifest and its contents.');
  cleanSource(composition.core, 'werg/tendriller', 'Core source');
  if (composition.core.source !== manifest.source_commit || composition.core.sourceTree !== manifest.source_tree)
    fail('SOURCE_MISMATCH', 'The composition core source must equal the manifest source.');
  const session = composition.chronolog?.session;
  cleanSource(session, 'werg/chronolog', 'Chronolog session source');
  if (!sameJson(Object.keys(composition.chronolog), ['session']))
    fail('SOURCE_UNEXPECTED', 'The composition must bind exactly one Chronolog source, the peer session; any other Chronolog package is not part of a current release.');
  if (!sameJson(composition.profiles, CURRENT_PROFILES))
    fail('PROFILES', 'The release must bind exactly the current events and browser SQL profiles; an obsolete or extended profile set is not accepted.');

  if (!Array.isArray(composition.components) || !Array.isArray(manifest.artifacts))
    fail('ROLE_RECORD', 'Manifest artifacts and composition components must be arrays.');
  for (const role of COMPOSITION_ROLES)
    if (composition.components.filter(item => item?.role === role).length !== 1)
      fail('ROLE_AMBIGUOUS', `The composition must bind exactly one ${role} component.`);
  const unexpected = composition.components.filter(item => !COMPOSITION_ROLES.includes(item?.role));
  if (unexpected.length > 0)
    fail('ROLE_UNEXPECTED', `The composition binds components that are not part of a current release: ${unexpected.map(item => item.role).join(', ')}.`);
  /** @type {Record<string, Readonly<Component & { path: string }>>} */
  const components = {};
  for (const role of SELECTED_ROLES) {
    const inComposition = composition.components?.filter(item => item?.role === role) ?? [];
    const inManifest = manifest.artifacts?.filter(item => item?.role === role) ?? [];
    if (inComposition.length !== 1 || inManifest.length !== 1)
      fail('ROLE_AMBIGUOUS', `The release must bind exactly one ${role} archive in both its manifest and composition.`);
    const [component] = inComposition, [artifact] = inManifest;
    const file = expectedFile(role, manifest.version, session.source);
    if (component.file !== file || artifact.file !== file) fail('ROLE_FILE', `The ${role} archive must be named ${file}.`);
    if (!SAFE_NAME.test(file) || !Number.isSafeInteger(component.size) || !SHA64.test(component.sha256 ?? '') ||
        component.size !== artifact.size || component.sha256 !== artifact.sha256)
      fail('ROLE_RECORD', `The manifest and composition disagree about the ${role} archive.`);
    if (artifact.url !== `https://github.com/werg/tendriller/releases/download/source-${manifest.source_commit}/${file}`)
      fail('ROLE_URL', `The ${role} archive must use its canonical source-qualified URL.`);
    const path = join(distDir, file);
    if (!existsSync(path)) fail('ARCHIVE_MISSING', `The selected ${role} archive is not present: ${file}`);
    const bytes = readFileSync(path);
    if (bytes.length !== component.size || sha256(bytes) !== component.sha256)
      fail('ARCHIVE_DIGEST', `The ${role} archive does not match its recorded size and SHA-256.`);
    components[role] = Object.freeze({ role, file, path, size: component.size, sha256: component.sha256 });
  }
  return Object.freeze({
    version: manifest.version, contract: manifest.contract, runtime: manifest.runtime, compositionId: id,
    source: Object.freeze({ core: composition.core, chronolog: session }),
    components: Object.freeze(components), profiles: CURRENT_PROFILES,
  });
}

/**
 * Never throws: a blocked or absent release is reported, not hidden.
 * @param {string} distDir
 * @returns {{ status: 'verified', release: SelectedRelease, code?: undefined, reason?: undefined }
 *   | { status: 'absent' | 'blocked', code: string, reason: string, release?: undefined }}
 */
export function inspectRelease(distDir) {
  try {
    if (!existsSync(join(distDir, 'manifest.json'))) return { status: 'absent', code: 'MANIFEST_MISSING', reason: `No release manifest at ${distDir}; no gate was executed.` };
    return { status: 'verified', release: selectRelease(distDir) };
  } catch (error) {
    if (error instanceof ReleaseSelectionError) return { status: 'blocked', code: error.code, reason: error.message };
    return { status: 'blocked', code: 'RELEASE_INSPECTION_FAILED', reason: `Release inspection failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** @param {SelectedRelease} release @param {keyof typeof CURRENT_PROFILES} profile */
export const profileBytes = (release, profile) =>
  CURRENT_PROFILES[profile].packages.reduce((sum, role) => sum + release.components[role].size, 0);
