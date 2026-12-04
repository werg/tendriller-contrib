// Validate cookbook sources against the exact commits CI checks out, not dirty siblings.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {readCookbooks} from './catalog.mjs';
const root=resolve(import.meta.dirname,'..');
const workflow=readFileSync(resolve(root,'.github/workflows/ci.yml'),'utf8');
const pins={tendriller:workflow.match(/TENDRILLER_SOURCE: ([a-f0-9]{40})/u)?.[1],chronolog:workflow.match(/CHRONOLOG_SOURCE: ([a-f0-9]{40})/u)?.[1]};
for(const [repo,pin]of Object.entries(pins)){
  if(!pin)throw Error(`Missing immutable ${repo} CI checkpoint`);
  const sources=new Set(readCookbooks(root).flatMap(entry=>entry.sources??[]).filter(source=>source.startsWith(repo+':')).map(source=>source.slice(repo.length+1)));
  for(const path of sources){
    try{execFileSync('git',['cat-file','-e',`${pin}:${path}`],{cwd:resolve(root,'..',repo),stdio:'pipe'});}
    catch{throw Error(`${repo} CI checkpoint ${pin} is missing ${path}`);}
  }
  console.log(`Verified ${sources.size} ${repo} source paths at ${pin}`);
}
