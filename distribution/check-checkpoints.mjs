// Validate cookbook sources against the pinned upstream commits (TENDRILLER_SOURCE, CHRONOLOG_SOURCE), not dirty siblings.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {relative, resolve} from 'node:path';
import {readCookbooks, walk} from './catalog.mjs';
import {markdownAnchors, upstreamLinkShapeProblem, upstreamLinks} from './upstream-links.mjs';
const root=resolve(import.meta.dirname,'..');
/** @type {Record<string, string>} */
const pins={};
for(const repo of ['tendriller','chronolog']){
  const pin=readFileSync(resolve(root,`${repo.toUpperCase()}_SOURCE`),'utf8').trim();
  if(!/^[a-f0-9]{40}$/u.test(pin))throw Error(`${repo.toUpperCase()}_SOURCE must name one commit`);
  pins[repo]=pin;
  try{execFileSync('git',['cat-file','-e',`${pin}^{commit}`],{cwd:resolve(root,'..',repo),stdio:'pipe'});}
  catch{throw Error(`../${repo} does not have ${pin}: run git fetch there`);}
  const sources=new Set(readCookbooks(root).flatMap(entry=>entry.sources??[]).filter(source=>source.startsWith(repo+':')).map(source=>source.slice(repo.length+1)));
  for(const path of sources){
    try{execFileSync('git',['cat-file','-e',`${pin}:${path}`],{cwd:resolve(root,'..',repo),stdio:'pipe'});}
    catch{throw Error(`${repo} CI checkpoint ${pin} is missing ${path}`);}
  }
  console.log(`Verified ${sources.size} ${repo} source paths at ${pin}`);
}
// Reader-facing links into the upstream repositories must resolve at the same checkpoints.
const readingFiles=[...walk(resolve(root,'cookbooks')),...walk(resolve(root,'guides')),...walk(resolve(root,'templates')),
  ...['README.md','SOURCES.md','agent.md'].map(name=>resolve(root,name))].filter(path=>path.endsWith('.md'));
const linkErrors=[];let linkCount=0;
for(const file of readingFiles){
  for(const link of upstreamLinks(readFileSync(file,'utf8'))){
    linkCount++;
    const where=`${relative(root,file)}: ${link.href}`;
    const shape=upstreamLinkShapeProblem(link);
    if(shape){linkErrors.push(`${relative(root,file)}: ${shape}`);continue;}
    const cwd=resolve(root,'..',link.repo);
    try{execFileSync('git',['cat-file','-e',`${pins[link.repo]}:${link.path}`],{cwd,stdio:'pipe'});}
    catch{linkErrors.push(`${where} is missing at ${link.repo} ${pins[link.repo]}`);continue;}
    if(link.anchor&&link.path.endsWith('.md')){
      const document=execFileSync('git',['show',`${pins[link.repo]}:${link.path}`],{cwd,encoding:'utf8',maxBuffer:64<<20});
      if(!markdownAnchors(document).has(link.anchor))linkErrors.push(`${where} names no heading #${link.anchor} at ${link.repo} ${pins[link.repo]}`);
    }
  }
}
if(linkErrors.length)throw Error(`Broken upstream links:\n${linkErrors.join('\n')}`);
console.log(`Verified ${linkCount} upstream links at the CI checkpoints`);
