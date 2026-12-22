// Validate cookbook sources against the exact commits CI checks out, not dirty siblings.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {relative, resolve} from 'node:path';
import {readCookbooks, walk} from './catalog.mjs';
import {markdownAnchors, upstreamLinkShapeProblem, upstreamLinks} from './upstream-links.mjs';
const root=resolve(import.meta.dirname,'..');
const workflow=readFileSync(resolve(root,'.github/workflows/ci.yml'),'utf8');
const pins={tendriller:workflow.match(/TENDRILLER_SOURCE: ([a-f0-9]{40})/u)?.[1],chronolog:workflow.match(/CHRONOLOG_SOURCE: ([a-f0-9]{40})/u)?.[1]};
for(const [repo,pin]of Object.entries(pins)){
  if(!pin)throw Error(`Missing immutable ${repo} CI checkpoint`);
  const sourceFile=resolve(root, `${repo.toUpperCase()}_SOURCE`);
  if(readFileSync(sourceFile,'utf8').trim()!==pin)throw Error(`${sourceFile} disagrees with CI checkpoint ${pin}`);
  const sources=new Set(readCookbooks(root).flatMap(entry=>entry.sources??[]).filter(source=>source.startsWith(repo+':')).map(source=>source.slice(repo.length+1)));
  for(const path of sources){
    try{execFileSync('git',['cat-file','-e',`${pin}:${path}`],{cwd:resolve(root,'..',repo),stdio:'pipe'});}
    catch{throw Error(`${repo} CI checkpoint ${pin} is missing ${path}`);}
  }
  console.log(`Verified ${sources.size} ${repo} source paths at ${pin}`);
}
// Match the archive embedded by the Tendriller checkpoint, not an installed or dirty sibling.
const tendriller=resolve(root,'..','tendriller');
const pinnedFile=path=>execFileSync('git',['show',`${pins.tendriller}:${path}`],{cwd:tendriller,maxBuffer:64<<20});
const dependency=JSON.parse(pinnedFile('package.json').toString()).devDependencies['@chronolog/peer-session'];
if(!/^file:test\/artifacts\/chronolog-peer-session-[a-f0-9]+\.tgz$/u.test(dependency))throw Error('Missing vendored peer-session at the Tendriller checkpoint');
const provenance=JSON.parse(execFileSync('tar',['-xzO','-f','-','package/provenance.json'],{input:pinnedFile(dependency.slice(5)),maxBuffer:8<<20}).toString());
const sourceTree=execFileSync('git',['rev-parse',`${pins.chronolog}^{tree}`],{cwd:resolve(root,'..','chronolog'),encoding:'utf8'}).trim();
if(provenance.format!=='chronolog-peer-session-package/v3'||provenance.repository!=='werg/chronolog'||
   provenance.source!==pins.chronolog||provenance.sourceTree!==sourceTree||provenance.dirty!==false){
  throw Error('Embedded peer-session does not match the clean Chronolog checkpoint');
}
console.log(`Verified clean embedded peer-session at ${provenance.source}`);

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
