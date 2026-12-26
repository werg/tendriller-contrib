import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CANONICAL_GROUPS, readCookbooks, readingCatalog, walk } from './catalog.mjs';
import { readTemplates, templateCatalog } from './templates.mjs';
import { gallery } from './gallery.mjs';
import { snapshotSource, finishSnapshotSource, snapshotContentPaths } from './snapshot-source.mjs';
import { packSnapshot } from './snapshot-archive.mjs';

/**
 * Rebase local Markdown links written relative to `guides/` so they resolve cleanly from the repo root.
 * @param {string} markdown
 * @param {string} root
 */
function rebaseGuideLinksToRoot(markdown, root) {
  const guidesDir = resolve(root, 'guides');
  return markdown.replace(/(\[[^\]]*\]\()([^\s)]+)((?:\s+"[^"]*")?\))/g, (whole, prefix, href, suffix) => {
    if (/^(?:https?:|mailto:|#)/.test(href)) return whole;
    const hashIndex = href.indexOf('#');
    const pathPart = hashIndex === -1 ? href : href.slice(0, hashIndex);
    const fragment = hashIndex === -1 ? '' : href.slice(hashIndex);
    const rebased = relative(root, resolve(guidesDir, pathPart)).replaceAll('\\', '/');
    return `${prefix}${rebased}${fragment}${suffix}`;
  });
}

/**
 * Render a Markdown template from `guides/` at the repository root by rebasing its links and
 * replacing `<!-- cookbook-index -->` with the generated index.
 * @param {string} root
 * @param {string} guideRelPath
 * @param {string} indexContent
 */
function renderRootIndex(root, guideRelPath, indexContent) {
  const template = readFileSync(resolve(root, guideRelPath), 'utf8');
  if (!template.includes('<!-- cookbook-index -->')) {
    throw new Error(`${guideRelPath}: missing <!-- cookbook-index --> placeholder`);
  }
  return rebaseGuideLinksToRoot(template, root).replace('<!-- cookbook-index -->', indexContent);
}

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');
const entries = readCookbooks(root);
const templateEntries = readTemplates(root);
const catalog = readingCatalog(entries);
const groups = CANONICAL_GROUPS.filter(group => entries.some(e => e.group === group));
const index = groups.map(group => `### ${group}\n\n` + entries.filter(e => e.group === group).map(e => `- [${e.title}](${e.path})${e.runnable ? ' *(runnable snippets)*' : ''} — ${e.summary}`).join('\n')).join('\n\n');
const readme = readFileSync(resolve(root, 'README.md'), 'utf8').replace(/<!-- cookbook-index:start -->[\s\S]*?<!-- cookbook-index:end -->/, `<!-- cookbook-index:start -->\n${index}\n<!-- cookbook-index:end -->`);
const agent = renderRootIndex(root, 'guides/agent-intro.md', index);
const llmsGroups = groups.map(group => `## ${group}\n\n` + entries.filter(e => e.group === group).map(e => `- [${e.title}](${e.path}): ${e.summary}`).join('\n')).join('\n\n');
const llms = renderRootIndex(root, 'guides/llms-intro.md', llmsGroups);
const outputs = new Map([
  ['catalog.json', JSON.stringify(catalog, null, 2) + '\n'],
  ['index.html', gallery(entries)],
  ['README.md', readme],
  ['agent.md', agent],
  ['llms.txt', llms],
  ['templates/index.json', JSON.stringify(templateCatalog(templateEntries, { includeArchiveHashes: false }), null, 2) + '\n'],
]);
for (const [path, content] of outputs) {
  if (check) {
    if (readFileSync(resolve(root, path), 'utf8') !== content) throw Error(`Generated file is stale: ${path}; run npm run build`);
  } else {
    writeFileSync(resolve(root, path), content);
  }
}
if (!check) {
  const initialSource = snapshotSource(root, process.env.SOURCE_COMMIT);
  const dist = resolve(root, 'dist'), site = resolve(dist, 'static');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(site, { recursive: true });
  for (const path of snapshotContentPaths) {
    mkdirSync(dirname(resolve(site, path)), { recursive: true });
    cpSync(resolve(root, path), resolve(site, path), { recursive: true });
  }
  const { commit: sourceCommit, dirty } = finishSnapshotSource(root, initialSource, process.env.SOURCE_COMMIT, site);
  const sourceBase = sourceCommit && !dirty ? `https://github.com/werg/tendriller-contrib/blob/${sourceCommit}` : undefined;
  // Current discovery follows main; a clean exported snapshot names its exact source.
  writeFileSync(resolve(site, 'catalog.json'), JSON.stringify(readingCatalog(entries, sourceBase), null, 2) + '\n');
  writeFileSync(resolve(site, 'index.html'), gallery(entries, sourceBase));
  mkdirSync(resolve(site, 'templates'), { recursive: true });
  writeFileSync(resolve(site, 'templates/index.json'), JSON.stringify(templateCatalog(templateEntries, { sourceBase }), null, 2) + '\n');
  for (const tpl of templateEntries) {
    writeFileSync(resolve(site, 'templates', tpl.archiveFile), tpl.archiveBytes);
  }
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const file = `tendriller-cookbooks-${pkg.version}.tgz`;
  writeFileSync(resolve(dist, file), packSnapshot(site));
  const digest = (/** @type {Buffer} */ bytes) => createHash('sha256').update(bytes).digest('hex');
  writeFileSync(resolve(dist, 'manifest.json'), JSON.stringify({
    format: 'tendriller-cookbook-snapshot',
    version: pkg.version,
    source_commit: sourceCommit,
    source_dirty: dirty,
    cookbooks: entries.length,
    artifacts: [{ file, sha256: digest(readFileSync(resolve(dist, file))) }],
    files: walk(site).map(path => ({ path: relative(site, path).replaceAll('\\', '/'), sha256: digest(readFileSync(path)) })),
  }, null, 2) + '\n');
}
console.log(`${check ? 'Verified' : 'Built'} ${entries.length} cookbook reading entries${check ? '' : ' and a content-only snapshot'}.`);
