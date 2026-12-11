import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createLog, createLogIdentity, LogApplicationSession, LogService, MemoryBytesStore } from '@chronolog/peer-session/log-service';
import { createOs } from '@chronolog/wasm-os';

// Executed by test-recipes from the pinned Tendriller checkout so its built kit,
// CLI, Wasm companion bytes, and packed peer-session are the ones under test.
const upstream = process.cwd();
const moduleAt = path => import(pathToFileURL(resolve(upstream, path)));

test('Studio stages and rejects a compiled proposal without changing the live file', { timeout: 120_000 }, async () => {
  const { runStudioTool } = await moduleAt('tools/cli/lib/studio-tools.mjs');
  const { imports, topics } = await moduleAt('docs/tutorial/templates/desktop/domain.mjs');
  const { bindPageTopics, pageLogDomains } = await moduleAt('session/log-page.mjs');
  const { installSandboxBuilder } = await moduleAt('session/sandbox-build.mjs');
  const { resolveWasmArtifact } = await moduleAt('tools/cli/lib/wasm-os-runtime.mjs');
  const host = new LogService({ identity: createLogIdentity(), store: new MemoryBytesStore() });
  const identity = createLogIdentity({ accountId: 'recipe-studio' });
  const genesis = await createLog(host, { creator: identity, domains: pageLogDomains({
    topics: { ...topics, 'os/desktop': { domain: 'os' } }, privateLog: false,
  }) });
  const app = await LogApplicationSession.open({ host, genesis, identity, store: new MemoryBytesStore(),
    syncIntervalMs: 0, derive: { policy: { mode: 'execute' }, attest: true } });
  try {
    await app.sync();
    await bindPageTopics(app, { cas: app.cas, imports, topics });
    await createOs(app, { name: 'desktop', domain: 'os', drive: 'vfs' });
    await installSandboxBuilder(app, { topic: 'os/desktop', wasmBytes: await readFile(resolveWasmArtifact('tendril-build.wasm')) });

    const write = (path, text) => runStudioTool(app, 'page_vfs_write', { path, text, preview: false, operationId: `seed.${path.replaceAll("/", ".")}` });
    const read = async path => (await runStudioTool(app, 'page_vfs_read', { path })).text;
    const targetPath = '/shared/app/page.tsx';
    const original = 'document.title = "Before";\n';
    const content = 'document.title = "After";\n';
    assert.equal((await write(targetPath, original)).materialized.outcome, 'accepted');
    assert.equal((await write('/shared/app/tendril.json', JSON.stringify({
      format: 'tendriller-page/v1', name: 'studio-recipe', entry: 'page.tsx', html: 'index.html',
    }))).materialized.outcome, 'accepted');
    assert.equal((await write('/shared/app/index.html', '<!doctype html><body><script type="module" src="./page.mjs"></script></body>')).materialized.outcome, 'accepted');
    const proposal = await runStudioTool(app, 'page_proposal_create', { title: 'Review title change', targetPath, content });
    assert.equal(proposal.materialized.outcome, 'accepted', JSON.stringify(proposal.materialized));
    assert.equal(proposal.build.ok, true, proposal.build.diagnostics);
    assert.match(proposal.diff, /\+document\.title = "After";/u);
    assert.equal(await read(proposal.stagedPath), content);
    assert.equal(await read(targetPath), original);
    const list = () => runStudioTool(app, 'page_proposal_list', {});
    assert.equal((await list()).proposals.find(p => p.id === proposal.proposalId)?.status, 'open');
    await assert.rejects(runStudioTool(app, 'page_proposal_decide', { proposalId: 'missing', decision: 'reject' }),
      { code: 'proposal_not_found' });
    const declined = await runStudioTool(app, 'page_proposal_decide', { proposalId: proposal.proposalId, decision: 'reject' });
    assert.equal(declined.materialized.outcome, 'accepted');
    assert.equal((await list()).proposals.find(p => p.id === proposal.proposalId)?.status, 'rejected');
    assert.equal(await read(targetPath), original);
  } finally {
    await app.close();
  }
});
