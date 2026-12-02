import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve, relative } from 'node:path';
import { readCookbooks, validateLocalLinks, walk } from './catalog.mjs';
import { readTemplates } from './templates.mjs';
import { publicSourceViolations } from './public-boundaries.mjs';
import { operationSetSourceViolations } from '../cookbooks/run-a-peer-application/checks/operation-set-source.mjs';
// A source names the file a cookbook was written from as `<repo>:<path>`. Paths in this
// repository must exist; sibling repositories are checked when checked out next to it.
const SOURCE_REPOS = new Set(['tendriller', 'tendriller-contrib', 'chronolog']);
function checkSource(id, source) {
  const match = /^([a-z-]+):([^\s:]+)$/.exec(source);
  assert.ok(match && SOURCE_REPOS.has(match[1]), `${id}: source must be <repo>:<path>, got ${source}`);
  const here = fileURLToPath(new URL('../', import.meta.url));
  const base = match[1] === 'tendriller-contrib' ? here : join(here, '..', match[1]);
  if (process.argv.includes('--require-siblings') || match[1] === 'tendriller-contrib' || existsSync(base)) assert.ok(existsSync(join(base, match[2])), `${id}: source ${source} does not exist`);
}
const root=fileURLToPath(new URL('../',import.meta.url));
const entries=readCookbooks(root);
const templateEntries=readTemplates(root);
const paths=[...walk(resolve(root,'cookbooks')),...walk(resolve(root,'guides')),resolve(root,'README.md'),resolve(root,'SOURCES.md'),resolve(root,'agent.md')];
const errors=validateLocalLinks(root,paths.filter(path=>path.endsWith('.md')));
assert.deepEqual(errors,[],errors.join('\n'));
for(const path of ['components','recipes','examples','tools','workflows','core.lock.json','vendor'])assert.ok(!existsSync(resolve(root,path)),`Retired product surface remains: ${path}`);
const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
assert.ok(!pkg.bin&&!pkg.exports,'Cookbook collection must not advertise executable package exports');
for(const entry of entries){assert.ok(!(entry.dependencies||entry.requires),'Reading catalog must not define an install graph');for(const source of entry.sources||[])checkSource(entry.id,source);}
for (const path of paths.filter(path => /\.(?:m?js|ts|html|md)$/.test(path))) {
  const isOpSetCheck = /[\\/]operation-set-source\.mjs$/u.test(path);
  const violations = isOpSetCheck ? [] : publicSourceViolations(readFileSync(path, 'utf8'), { markdown: path.endsWith('.md') });
  assert.deepEqual(violations, [], `${relative(root, path)}: ${violations.join('; ')}`);
  if (/^cookbooks[\\/](?:run-a-peer-application|coordinate-participants|capture-reviewed-evidence)[\\/]/u.test(relative(root,path)) && !path.endsWith('.test.mjs') && !isOpSetCheck) {
    const removed = operationSetSourceViolations(readFileSync(path,'utf8'));
    assert.deepEqual(removed, [], `${relative(root,path)}: ${removed.join('; ')}`);
    assert.ok(!relative(root,path).includes('peer-generation'), 'Retired runner filename remains');
  }
}
for (const tpl of templateEntries) {
  for (const filePath of walk(tpl.directory).filter(p => /\.(?:m?js|ts|html|md)$/.test(p))) {
    const violations = publicSourceViolations(readFileSync(filePath, 'utf8'), { markdown: filePath.endsWith('.md') });
    assert.deepEqual(violations, [], `${relative(root, filePath)}: ${violations.join('; ')}`);
  }
}
console.log(`Validated ${entries.length} guides, ${templateEntries.length} global templates, local reading links, and public boundaries.`);
