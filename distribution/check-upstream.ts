// Verify upstream `sources:` entries and `https://github.com/werg/(tendriller|chronolog|chronolog-os)/blob/HEAD/...`
// links & Markdown #anchors against real local checkouts.
//
//   node distribution/check-upstream.ts [--tendriller DIR] [--chronolog DIR] [--chronolog-os DIR]
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { extractMarkdownAnchors, readCookbooks, stripCodeFences, walk } from './catalog.ts';

const USAGE = 'Usage: node distribution/check-upstream.ts [--tendriller DIR] [--chronolog DIR] [--chronolog-os DIR]';
const GH_LINK_RE = /\[[^\]]*\]\((https:\/\/github\.com\/werg\/(tendriller|chronolog|chronolog-os)\/blob\/(?:HEAD|main)\/([^\s)#]+)(?:#([^\s)]+))?)(?:\s+"[^"]*")?\)/g;

export type UpstreamCheckouts = Partial<Record<'tendriller' | 'chronolog' | 'chronolog-os', string>>;

export interface UpstreamCheckResult {
  activeRepos: string[];
  checkedSources: number;
  checkedLinks: number;
  errors: string[];
}

/** Verify `sources:` entries and GitHub `blob/HEAD` links for the supplied upstream checkouts. */
export function checkUpstream(root: string, checkouts: UpstreamCheckouts): UpstreamCheckResult {
  const repos: Record<string, string> = { 'tendriller-contrib': root };
  for (const [name, dir] of Object.entries(checkouts)) {
    if (!dir) continue;
    const abs = resolve(dir);
    if (!existsSync(abs)) throw new Error(`Checkout directory for ${name} does not exist: ${abs}`);
    repos[name] = abs;
  }
  const activeRepos = Object.keys(repos).filter(r => r !== 'tendriller-contrib');
  if (activeRepos.length === 0) throw new Error(USAGE);

  const anchorCache = new Map<string, Set<string>>();
  const anchorsFor = (file: string): Set<string> => {
    let cached = anchorCache.get(file);
    if (!cached) {
      cached = extractMarkdownAnchors(readFileSync(file, 'utf8'));
      anchorCache.set(file, cached);
    }
    return cached;
  };

  const errors: string[] = [];
  let checkedSources = 0;
  let checkedLinks = 0;

  const entries = readCookbooks(root);
  for (const entry of entries) {
    for (const source of entry.sources || []) {
      const match = /^([a-z0-9-]+):([^\s#]+)(?:#([^\s]+))?$/.exec(source);
      const repo = match?.[1];
      const targetPath = match?.[2];
      const fragment = match?.[3];
      if (!repo || !targetPath) {
        errors.push(`${entry.path}: malformed source "${source}"`);
        continue;
      }
      const base = repos[repo];
      if (!base) continue;
      checkedSources++;
      const resolved = resolve(base, targetPath);
      const rel = relative(base, resolved);
      if (rel === '..' || rel.startsWith('..' + sep) || !existsSync(resolved)) {
        errors.push(`${entry.path}: missing upstream source ${source}`);
        continue;
      }
      if (fragment && resolved.endsWith('.md')) {
        if (!anchorsFor(resolved).has(fragment)) {
          errors.push(`${entry.path}: missing anchor #${fragment} in upstream source ${source}`);
        }
      }
    }
  }

  const docPaths = [
    ...walk(resolve(root, 'cookbooks')),
    ...walk(resolve(root, 'guides')),
    ...walk(resolve(root, 'templates')),
    resolve(root, 'README.md'),
    resolve(root, 'SOURCES.md'),
    resolve(root, 'agent.md'),
    resolve(root, 'llms.txt'),
  ].filter(path => existsSync(path) && (path.endsWith('.md') || path.endsWith('llms.txt')));

  for (const path of docPaths) {
    const text = stripCodeFences(readFileSync(path, 'utf8'));
    for (const match of text.matchAll(GH_LINK_RE)) {
      const [, url, repo, rawTarget, rawFragment] = match;
      if (!url || !repo || !rawTarget) continue;
      const base = repos[repo];
      if (!base) continue;
      checkedLinks++;
      let decoded: string;
      try { decoded = decodeURIComponent(rawTarget); } catch {
        errors.push(`${relative(root, path)}: invalid upstream link ${url}`);
        continue;
      }
      const resolved = resolve(base, decoded);
      const rel = relative(base, resolved);
      if (rel === '..' || rel.startsWith('..' + sep) || !existsSync(resolved)) {
        errors.push(`${relative(root, path)}: missing upstream file ${url}`);
        continue;
      }
      if (rawFragment && resolved.endsWith('.md')) {
        let fragment: string;
        try { fragment = decodeURIComponent(rawFragment); } catch {
          errors.push(`${relative(root, path)}: invalid upstream anchor ${url}`);
          continue;
        }
        if (!anchorsFor(resolved).has(fragment)) {
          errors.push(`${relative(root, path)}: missing upstream anchor #${fragment} in ${url}`);
        }
      }
    }
  }

  return { activeRepos, checkedSources, checkedLinks, errors };
}

function main(): void {
  const { values } = parseArgs({
    options: {
      tendriller: { type: 'string' },
      chronolog: { type: 'string' },
      'chronolog-os': { type: 'string' },
    },
  });
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const { activeRepos, checkedSources, checkedLinks, errors } = checkUpstream(root, {
    tendriller: values.tendriller,
    chronolog: values.chronolog,
    'chronolog-os': values['chronolog-os'],
  });
  if (errors.length) {
    for (const error of errors) console.error(error);
    process.exitCode = 1;
    return;
  }
  console.log(`Verified ${checkedSources} upstream sources and ${checkedLinks} GitHub HEAD links/anchors against ${activeRepos.join(', ')}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); }
  catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }
}
