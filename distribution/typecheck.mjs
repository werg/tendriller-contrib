// Type-check every hand-written JavaScript file: run each project in types/, then fail if a file
// Git knows (or would add) is in none of them.
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROJECTS = Object.freeze(['types/tsconfig.node.json', 'types/tsconfig.browser.json']);

/**
 * The JavaScript files that no project checked.
 * @param {string} root
 * @param {string[]} sources repository-relative paths
 * @param {Set<string>} checked absolute paths
 */
export function uncovered(root, sources, checked) {
  return sources.filter(path => /\.(?:c|m)?jsx?$/u.test(path) && !checked.has(resolve(root, path)));
}

function main() {
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const tsc = resolve(root, 'node_modules/typescript/bin/tsc');
  const checked = new Set();
  let failed = false;
  for (const project of PROJECTS) {
    const result = spawnSync(process.execPath, [tsc, '-p', project, '--listFiles'],
      { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (result.error) throw result.error;
    for (const line of result.stdout.split(/\r?\n/u)) {
      if (!line) continue;
      if (/^(?:\/|[A-Za-z]:\/)[^(]*$/u.test(line)) checked.add(resolve(line));
      else console.error(line);
    }
    if (result.status !== 0) { process.stderr.write(result.stderr); failed = true; }
  }
  const sources = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const missed = uncovered(root, sources, checked);
  for (const path of missed) console.error(`No type-check project covers ${path}; add it to types/tsconfig.*.json`);
  if (failed || missed.length) process.exit(1);
  console.log(`Type-checked ${sources.filter(path => /\.(?:c|m)?jsx?$/u.test(path)).length} JavaScript files in ${PROJECTS.length} projects.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
