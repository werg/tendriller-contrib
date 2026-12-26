// Type-check every TypeScript file against the declarations Tendriller ships: run each project
// in types/, fail if any TypeScript file Git knows (or would add) is in none of them, and enforce
// the zero-JavaScript guardrail (no .js/.mjs/.cjs/.jsx files in this repository).
//
//   node distribution/typecheck.ts --tendriller DIR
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

export const PROJECTS = Object.freeze(['types/tsconfig.node.json', 'types/tsconfig.browser.json'] as const);
const USAGE = 'Usage: node distribution/typecheck.ts --tendriller DIR (a Tendriller checkout with built packages)';
const TS_FILE_RE = /\.(?:c|m)?tsx?$/u;
const JS_FILE_RE = /\.(?:c|m)?jsx?$/u;

/** The TypeScript files that no project checked. */
export function uncovered(root: string, sources: string[], checked: ReadonlySet<string>): string[] {
  return sources.filter(path => TS_FILE_RE.test(path) && !checked.has(resolve(root, path)));
}

/** Reject any tracked or untracked non-ignored JavaScript source file (zero-JS guardrail). */
export function forbiddenJsFiles(sources: string[]): string[] {
  return sources.filter(path => JS_FILE_RE.test(path));
}

interface PackageExportsManifest {
  name: string;
  exports: Record<string, string | { types?: string }>;
}

/** `paths` entries for each export of a package that declares types. */
export function exportPaths(directory: string): Record<string, string[]> {
  const manifest = join(directory, 'package.json');
  if (!existsSync(manifest)) throw new Error(`No package at ${directory}; build it first`);
  const { name, exports } = JSON.parse(readFileSync(manifest, 'utf8')) as PackageExportsManifest;
  const paths: Record<string, string[]> = {};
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
 */
export function compilerHost(options: ts.CompilerOptions, from: string): ts.CompilerHost {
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
 */
export function resolveSharedPackage(tendriller: string, root: string, name: string): { dir: string; fromUpstream: boolean } {
  const upstream = resolve(tendriller, 'node_modules', name);
  const chosen = existsSync(upstream) ? upstream : resolve(root, 'node_modules', name);
  return { dir: realpathSync(chosen), fromUpstream: existsSync(upstream) };
}

/** Type-check one project with the package mappings added. */
function check(
  project: string,
  paths: Record<string, string[]>,
  peerFrom: string,
  strictLibs: boolean,
): { diagnostics: ts.Diagnostic[]; files: string[] } {
  const host: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic: ts.Diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    },
  };
  const config = ts.getParsedCommandLineOfConfigFile(project, {}, host);
  if (!config) throw new Error(`Cannot read ${project}`);
  const options: ts.CompilerOptions = {
    ...config.options,
    paths,
    ...(strictLibs ? { skipLibCheck: false } : {}),
  };
  const program = ts.createProgram({ rootNames: config.fileNames, options, host: compilerHost(options, peerFrom) });
  return {
    diagnostics: [...config.errors, ...ts.getPreEmitDiagnostics(program)],
    files: program.getSourceFiles().map(file => resolve(file.fileName)),
  };
}

function main(): void {
  const { values } = parseArgs({
    options: {
      tendriller: { type: 'string' },
      'strict-libs': { type: 'boolean' },
    },
  });
  if (!values.tendriller) throw new Error(USAGE);
  const strictLibs = values['strict-libs'] === true;
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const tendriller = resolve(values.tendriller);
  const peerPkg = resolveSharedPackage(tendriller, root, '@chronolog/peer-session');
  const browserPkg = resolveSharedPackage(tendriller, root, '@chronolog/browser');
  const peer = peerPkg.dir;
  const peerFrom = peerPkg.fromUpstream ? join(tendriller, 'package.json') : join(root, 'package.json');
  const paths: Record<string, string[]> = Object.assign(
    exportPaths(peer),
    exportPaths(browserPkg.dir),
    ...['sdk', 'kit', 'tools'].map(name => exportPaths(join(tendriller, 'dist', name))),
  );
  const checked = new Set<string>();
  let failed = false;
  for (const project of PROJECTS) {
    const { diagnostics, files } = check(resolve(root, project), paths, peerFrom, strictLibs);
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
  const jsFiles = forbiddenJsFiles(sources);
  for (const path of jsFiles) console.error(`JavaScript file is not allowed in tendriller-contrib (migrate to TypeScript): ${path}`);
  const anyRe = new RegExp(`(?::\\s*a` + `ny\\b|\\bas\\s+a` + `ny\\b|<a` + `ny>|Array<\\s*a` + `ny\\s*>|Record<[^,>\\n]+,\\s*a` + `ny\\s*>|\\ba` + `ny\\s*\\[\\])`, 'g');
  const suppressRe = /^\s*\/\/\s*(@ts-ignore|@ts-nocheck)\b/gm;
  const stripCode = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, ' ');
  const hygieneErrors: string[] = [];
  for (const path of sources.filter(p => TS_FILE_RE.test(p))) {
    const raw = readFileSync(resolve(root, path), 'utf8');
    for (const m of raw.matchAll(suppressRe)) hygieneErrors.push(`${path}: forbidden ${m[1]}`);
    const count = stripCode(raw).match(anyRe)?.length ?? 0;
    if (count > 0) hygieneErrors.push(`${path}: ${count} explicit \`any\` usage(s)`);
  }
  for (const err of hygieneErrors) console.error(`TypeScript hygiene violation: ${err}`);
  if (failed || missed.length || jsFiles.length || hygieneErrors.length) { process.exitCode = 1; return; }
  console.log(`Type-checked ${sources.filter(path => TS_FILE_RE.test(path)).length} TypeScript files in ${PROJECTS.length} projects (0 JavaScript files, 0 explicit any).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); }
  catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }
}
