import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative } from 'node:path';
import { readCookbooks, validateLocalLinks, walk } from './catalog.mjs';
import { readTemplates } from './templates.mjs';
import { publicSourceViolations } from './public-boundaries.mjs';
// A source names the file a cookbook was written from as `<repo>:<path>`. Paths in this repository
// must exist; check-checkpoints.mjs checks the others at their pinned commits.
const SOURCE_REPOS = new Set(['tendriller', 'tendriller-contrib', 'chronolog']);
/** @param {string} id @param {string} source */
function checkSource(id, source) {
  const match = /^([a-z-]+):([^\s:]+)$/.exec(source);
  assert.ok(match && SOURCE_REPOS.has(match[1]), `${id}: source must be <repo>:<path>, got ${source}`);
  if (match[1] === 'tendriller-contrib') assert.ok(existsSync(resolve(root, match[2])), `${id}: source ${source} does not exist`);
}
const root=fileURLToPath(new URL('../',import.meta.url));
const entries=readCookbooks(root);
const templateEntries=readTemplates(root);
const paths=[...walk(resolve(root,'cookbooks')),...walk(resolve(root,'guides')),resolve(root,'README.md'),resolve(root,'templates/README.md'),resolve(root,'SOURCES.md'),resolve(root,'agent.md')];
const errors=validateLocalLinks(root,paths.filter(path=>path.endsWith('.md')));
assert.deepEqual(errors,[],errors.join('\n'));
const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
assert.ok(!pkg.bin&&!pkg.exports,'Cookbook collection must not advertise executable package exports');
for(const entry of entries){assert.ok(!(Reflect.get(entry,'dependencies')||Reflect.get(entry,'requires')),'Reading catalog must not define an install graph');for(const source of entry.sources||[])checkSource(entry.id,source);}
const consumerPaths = new Set([
  ...paths,
  ...templateEntries.flatMap(tpl => walk(tpl.directory)),
]);
for (const path of consumerPaths) {
  if (!/\.(?:m?js|ts|html|md)$/.test(path) || path.endsWith('.test.mjs')) continue;
  const violations = publicSourceViolations(readFileSync(path, 'utf8'), { markdown: path.endsWith('.md') });
  assert.deepEqual(violations, [], `${relative(root, path)}: ${violations.join('; ')}`);
}
console.log(`Validated ${entries.length} guides, ${templateEntries.length} global templates, local reading links, and public boundaries.`);
