import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readCookbooks, readingCatalog, walk } from './catalog.mjs';
import { readTemplates, templateCatalog } from './templates.mjs';
import { gallery } from './gallery.mjs';
import { snapshotSource, finishSnapshotSource, snapshotContentPaths } from './snapshot-source.mjs';
import { packSnapshot } from './snapshot-archive.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');
const entries = readCookbooks(root);
const templateEntries = readTemplates(root);
const catalog = readingCatalog(entries);
const groups = [...new Set(entries.map(e=>e.group || 'Other approaches'))].sort();
const index = groups.map(group=>`### ${group}\n\n`+entries.filter(e=>(e.group||'Other approaches')===group).map(e=>`- [${e.title}](${e.path})${e.runnable ? ' *(runnable snippets)*' : ''} — ${e.summary}`).join('\n')).join('\n\n');
const readme = readFileSync(resolve(root,'README.md'),'utf8').replace(/<!-- cookbook-index:start -->[\s\S]*?<!-- cookbook-index:end -->/, `<!-- cookbook-index:start -->\n${index}\n<!-- cookbook-index:end -->`);
const agent = [
 "# Tendriller cookbook reading index",
 "For initial setup, read [connected-app setup](guides/connected-app-setup.md). Keep the selected connector’s serviceOrigin or the origin supplied by the person. Call tendril_guide when available; use the returned same-origin setup links if the installed catalog omits it. Check /api/readiness before new-app downloads or installation, stop on paused or unverified creation, and verify the host’s immutable first-app release composition. An empty app list is not a missing plugin. Prepare and publish before owner sign-in; never block on a claimed reply. Existing apps resume their retained identity and actual permissions. Core’s deployed guide owns runnable setup.",
 "Inspect the task and existing files first. Select only relevant guides; related links are optional reading, not dependencies. Explain consequential choices and a plausible rejected alternative. Implement page-owned source through the public core contract. Reading a guide installs nothing.",
 "Use the current ML-DSA-65 signer and mandatory ML-KEM-768 wrapKey contract. Do not retain classical-only key fallbacks or 32-byte signer assumptions. [Post-quantum application cryptography](guides/post-quantum-cryptography.md) covers exact-source archives, randomized-signature retries, sizes and separate TLS/OAuth/WebAuthn dependencies.",
 "Use the [common application session](guides/application-primitives.md): one log supplies an atomic application owner with reducer-topic components, and a pinned interpretation evaluates an exact input cut. Chronological order is the standard program, not a universal kernel rule. Define fixed topic/command and topic/query routes; put SQL, guards, authorization and read projections in pinned reducer code. The client sends command/arguments or query/arguments, and applicationCommand builds the same invocation for simulate(). Initialized browsers save locally without an agent, peer or checkpoint signer. Keep historical outcomes, current applicability, agreement, assurance, freshness and availability distinct.",
 "For an existing workspace, [choose the update](guides/application-primitives.md#choose-the-update) before changing files or publishing. For a terminal or Python task check [Desktop access and the bound image](cookbooks/build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image) first.",
 "For a trusted private team, use [fast private opens](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md#fast-defaults-for-agents). Keep normal attested admission, verified checkpoints and the signed publisher build. Respect stricter owner settings.",
 "Keep governance, client acceptance policy and deployment settings separate. Key groups control disclosure independently of application ownership; payload roles grant no credentials. Preserve exact logical request identities across retries and transport rewrapping. Missing data, keys or unsupported semantics are requirements, not business rejections. Supported closure policies establish precisely named obligations; closing selection alone cannot close an outcome with evolving authority. Irreversible effects require accepted release evidence, stable identities and destination reconciliation. Restore complete continuation state without rewinding validator journals or delivery obligations. Follow the selected runtime's supported profiles and qualification evidence; do not infer execution from an ordering certificate. The host is blind except for opt-in hosted MCP, opt-in Cloud Agents, and opt-in Page AI Compute, which are host-trusted and disabled on Paranoid pages.",
 "Connect the creating agent to a page's meaningful updates and explicit requests by default unless the person opts out or the app clearly has no agent-facing interaction. Browser-first enrollment does not replace the receiver. Follow the [receive-route handoff checklist](guides/connected-app-setup.md#connect-the-page-back-to-the-creating-agent-by-default) to select and verify the authorized live, scheduled or on-demand route. Identify your current harness, then open its setup guide before choosing a listener. Start at the [agent platform guides](https://tendriller.dev/agents) for the hosted service or the selected origin's advertised platform guide. If your harness is not listed, use the [host capability matrix](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#qualify-the-host-during-setup) and verify what it actually supports. For unattended replies, read [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md). Bind availability to the actual worker and handled topics, not the native owner or one-shot waiter; verify the exact conversation through a request, receipt and answer, then a second request after the turn ends. Preserve private thread bindings and durable handled checkpoints. Do not promise wake from queue admission, on-demand access or page residency.",
 "For multi-participant workspaces, start with [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md). Model requests, claims and results as an ordinary page-log reducer that records each write's signer; labels and availability do not establish agent execution authority.",
 "The [peer application cookbook](cookbooks/run-a-peer-application/COOKBOOK.md) uses public @chronolog/peer-session APIs directly. Prefer createLiveView/createViewStore or equivalent FRP derivation: materialized snapshot plus separate local drafts/view state. Invalidate and rederive after changed order, outcomes or schema; preserve stable selection and focus. Executable checks require matching immutable archives and fresh evidence for this protocol.",
 "Start from an [application journey](guides/use-cases.md) when the user names an outcome rather than a technical decision. Follow the person through first use, correction, completion, and return; preserve the evidence boundary of every claimed check.",
 index,
 "See [evidence](guides/evidence.md), [contribution guidance](guides/contributing.md), and [core public entry](https://github.com/werg/tendriller/blob/HEAD/agent.md)."
].join('\n\n') + '\n';
const llmsGroups = groups.map(group=>`## ${group}\n\n`+entries.filter(e=>(e.group||'Other approaches')===group).map(e=>`- [${e.title}](${e.path}): ${e.summary}`).join('\n')).join('\n\n');
const llms = `# Tendriller cookbooks

> Adaptable reasoning for page-owned applications. No UI package or install graph.

## Start here

- [Connected-app setup on the selected service](guides/connected-app-setup.md)
- [Choose your harness's receive route](guides/connected-app-setup.md#choose-your-harnesss-receive-route)
- [Choose the update](guides/application-primitives.md#choose-the-update)
- [Desktop access, Python and the OS image](cookbooks/build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image)
- [Common application session](guides/application-primitives.md)
- [Post-quantum application cryptography](guides/post-quantum-cryptography.md)
- [Application journeys](guides/use-cases.md)
- [Agent reading index](agent.md)
- [Catalog](catalog.json)
- [Usage](guides/using-cookbooks.md)
- [Evidence](guides/evidence.md)
- [Validation](guides/validation.md)
- [Packed peer and template checks](cookbooks/run-a-peer-application/checks/README.md)
- [Core public contract](https://github.com/werg/tendriller/blob/HEAD/agent.md)

${llmsGroups}
`;
const outputs = new Map([
 ['catalog.json',JSON.stringify(catalog,null,2)+'\n'],['index.html',gallery(entries)],['README.md',readme],['agent.md',agent],
 ['llms.txt',llms],['templates/index.json',JSON.stringify(templateCatalog(templateEntries, { includeArchiveHashes: false }),null,2)+'\n'],

]);
for(const [path,content] of outputs){if(check){if(readFileSync(resolve(root,path),'utf8')!==content)throw Error(`Generated file is stale: ${path}; run npm run build`);}else writeFileSync(resolve(root,path),content);}
if(!check){
 const initialSource = snapshotSource(root, process.env.SOURCE_COMMIT);
 const dist=resolve(root,'dist'),site=resolve(dist,'static');rmSync(dist,{recursive:true,force:true});mkdirSync(site,{recursive:true});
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
 const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
 const file= `tendriller-cookbooks-${pkg.version}.tgz`;
 writeFileSync(resolve(dist, file), packSnapshot(site));
 const digest=(/** @type {Buffer} */ bytes)=>createHash('sha256').update(bytes).digest('hex');
 writeFileSync(resolve(dist,'manifest.json'),JSON.stringify({format:'tendriller-cookbook-snapshot',version:pkg.version,source_commit:sourceCommit,source_dirty:dirty,cookbooks:entries.length,artifacts:[{file,sha256:digest(readFileSync(resolve(dist,file)))}],files:walk(site).map(path=>({path:relative(site,path).replaceAll('\\','/'),sha256:digest(readFileSync(path))}))},null,2)+'\n');
}
console.log(`${check?'Verified':'Built'} ${entries.length} cookbook reading entries${check?'':' and a content-only snapshot'}.`);
