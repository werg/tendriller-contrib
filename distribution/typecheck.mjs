// Type-check every hand-written JavaScript file against the declarations Tendriller ships: run each
// project in types/, then fail if a file Git knows (or would add) is in none of them.
//
//   node distribution/typecheck.mjs --tendriller DIR
//
// DIR is a Tendriller checkout with built packages (`npm run build && npm run build:tools`). The
// @tendriller/* imports resolve to DIR/dist through each package's `exports`. Every import of
// @chronolog/peer-session and @chronolog/browser resolves to DIR/node_modules first (falling back
// to local node_modules only when absent in DIR), so the built packages' types and this
// repository's are always the exact same copy.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';

export const PROJECTS = Object.freeze(['types/tsconfig.node.json', 'types/tsconfig.browser.json']);
const USAGE = 'Usage: node distribution/typecheck.mjs --tendriller DIR (a Tendriller checkout with built packages)';

/**
 * The JavaScript files that no project checked.
 * @param {string} root
 * @param {string[]} sources repository-relative paths
 * @param {Set<string>} checked absolute paths
 */
export function uncovered(root, sources, checked) {
  return sources.filter(path => /\.(?:c|m)?jsx?$/u.test(path) && !checked.has(resolve(root, path)));
}

/**
 * `paths` entries for each export of a package that declares types.
 * @param {string} directory
 * @returns {Record<string, string[]>}
 */
export function exportPaths(directory) {
  const manifest = join(directory, 'package.json');
  if (!existsSync(manifest)) throw new Error(`No package at ${directory}; build it first`);
  /** @type {{ name: string, exports: Record<string, string | { types?: string }> }} */
  const { name, exports } = JSON.parse(readFileSync(manifest, 'utf8'));
  /** @type {Record<string, string[]>} */
  const paths = {};
  for (const [key, target] of Object.entries(exports)) {
    if (typeof target === 'string' || !target.types) continue;
    const types = join(directory, target.types);
    if (!target.types.includes('*') && !existsSync(types)) throw new Error(`${name} has no declarations at ${types}; build it first`);
    paths[name + key.slice(1)] = [types];
  }
  return paths;
}

/**
 * A compiler host that resolves `/// <reference types>` of peer-session, which `paths` does not map,
 * from the directory that owns the chosen `@chronolog/peer-session` package.
 * @param {ts.CompilerOptions} options
 * @param {string} from a file inside the directory that owns the chosen `@chronolog/peer-session`
 */
function compilerHost(options, from) {
  const host = ts.createCompilerHost(options);
  host.resolveTypeReferenceDirectiveReferences = (references, containingFile, redirected, settings, source) =>
    references.map(reference => {
      const name = typeof reference === 'string' ? reference : reference.fileName;
      return ts.resolveTypeReferenceDirective(name, name.startsWith('@chronolog/peer-session') ? from : containingFile,
        settings, host, redirected, undefined, source?.impliedNodeFormat);
    });
  return host;
}

/**
 * Resolve a shared `@chronolog/*` package from the upstream Tendriller checkout first so its
 * declarations match the built `@tendriller/*` packages, falling back to this repository only when
 * absent there.
 * @param {string} tendriller
 * @param {string} root
 * @param {string} name
 */
function resolveSharedPackage(tendriller, root, name) {
  const upstream = resolve(tendriller, 'node_modules', name);
  const chosen = existsSync(upstream) ? upstream : resolve(root, 'node_modules', name);
  return { dir: realpathSync(chosen), fromUpstream: existsSync(upstream) };
}

/**
 * Type-check one project with the package mappings added.
 * @param {string} project
 * @param {Record<string, string[]>} paths
 * @param {string} peerFrom
 */
function check(project, paths, peerFrom) {
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (/** @type {ts.Diagnostic} */ diagnostic) => {
    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
  } };
  const config = ts.getParsedCommandLineOfConfigFile(project, {}, host);
  if (!config) throw new Error(`Cannot read ${project}`);
  const options = { ...config.options, paths };
  const program = ts.createProgram({ rootNames: config.fileNames, options, host: compilerHost(options, peerFrom) });
  return {
    diagnostics: [...config.errors, ...ts.getPreEmitDiagnostics(program)],
    files: program.getSourceFiles().map(file => resolve(file.fileName)),
  };
}

function main() {
  const { values } = parseArgs({ options: { tendriller: { type: 'string' } } });
  if (!values.tendriller) throw new Error(USAGE);
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const tendriller = resolve(values.tendriller);
  const peerPkg = resolveSharedPackage(tendriller, root, '@chronolog/peer-session');
  const browserPkg = resolveSharedPackage(tendriller, root, '@chronolog/browser');
  const peer = peerPkg.dir;
  const peerFrom = peerPkg.fromUpstream ? join(tendriller, 'package.json') : join(root, 'package.json');
  const paths = Object.assign(exportPaths(peer), exportPaths(browserPkg.dir),
    ...['sdk', 'kit', 'tools'].map(name => exportPaths(join(tendriller, 'dist', name))));
  const checked = new Set();
  let failed = false;
  for (const project of PROJECTS) {
    const { diagnostics, files } = check(resolve(root, project), paths, peerFrom);
    if (diagnostics.length) {
      process.stderr.write(ts.formatDiagnostics(diagnostics, {
        getCurrentDirectory: () => root, getCanonicalFileName: name => name, getNewLine: () => '\n',
      }));
      failed = true;
    }
    for (const file of files) {
      checked.add(file);
      if (file.includes(`${sep}@chronolog${sep}peer-session${sep}`) && !file.startsWith(peer + sep)) {
        console.error(`A second copy of @chronolog/peer-session was loaded: ${file}`);
        failed = true;
      }
    }
  }
  const sources = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(path => path && existsSync(resolve(root, path)));
  const missed = uncovered(root, sources, checked);
  for (const path of missed) console.error(`No type-check project covers ${path}; add it to types/tsconfig.*.json`);
  if (failed || missed.length) { process.exitCode = 1; return; }
  console.log(`Type-checked ${sources.filter(path => /\.(?:c|m)?jsx?$/u.test(path)).length} JavaScript files in ${PROJECTS.length} projects.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); }
  catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }
}
