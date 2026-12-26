import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readCookbooks, scanBannedTerms, validateLocalLinks, validateSourcesFormat, walk } from './catalog.mjs';
import { readTemplates } from './templates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const entries = readCookbooks(root);
const templateEntries = readTemplates(root);
const linkPaths = [
  ...walk(resolve(root, 'cookbooks')),
  ...walk(resolve(root, 'guides')),
  ...walk(resolve(root, 'templates')),
  resolve(root, 'README.md'),
  resolve(root, 'SOURCES.md'),
  resolve(root, 'agent.md'),
  resolve(root, 'llms.txt'),
].filter(path => path.endsWith('.md') || path.endsWith('llms.txt'));

const scanPaths = [
  ...walk(resolve(root, 'cookbooks')),
  ...walk(resolve(root, 'guides')),
  ...walk(resolve(root, 'templates')),
  resolve(root, 'README.md'),
  resolve(root, 'agent.md'),
  resolve(root, 'llms.txt'),
].filter(path => /\.(?:md|mjs|js|json|html|txt|css)$/u.test(path));

const errors = [
  ...validateLocalLinks(root, linkPaths),
  ...validateSourcesFormat(root, entries),
  ...scanBannedTerms(root, scanPaths),
];
assert.deepEqual(errors, [], errors.join('\n'));
console.log(`Validated ${entries.length} guides, ${templateEntries.length} global templates, local links/anchors, sources format and legacy-term hygiene.`);
