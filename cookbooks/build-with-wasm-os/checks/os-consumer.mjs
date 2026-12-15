import assert from 'node:assert/strict';
import { createOsBridge } from '@tendriller/core/os-bridge';
import { validateChronologView } from '@tendriller/core/view-protocol';
import { importWasmOs } from '@tendriller/kit/helpers/wasm-os-setup';
import {
  createBuiltinRuntime, createLog, createLogIdentity, LogApplicationSession, LogService,
  machineProvider, MemoryBytesStore,
} from '@chronolog/peer-session/log-service';

const identity = createLogIdentity();
const host = new LogService({ identity: createLogIdentity(), store: new MemoryBytesStore() });
const legacyDomainOptions = process.argv.includes('--log-service') ? {} : { label: 'public', order: 'arrival' };
const genesis = await createLog(host, { creator: identity, domains: [
  { domain: 'os', isDefaultDomain: true, topics: ['os/desktop', 'vfs'], ...legacyDomainOptions },
] });
const app = await LogApplicationSession.open({ host, genesis, identity, store: new MemoryBytesStore(), syncIntervalMs: 0,
  derive: { policy: { mode: 'execute' }, attest: true },
  builtins: createBuiltinRuntime({ providers: [machineProvider()] }),
});
try {
  const { createOs } = await importWasmOs();
  await createOs(app, { name: 'desktop', domain: 'os', drive: 'vfs', claimedAccounts: false });
  const os = createOsBridge(app);
  assert.equal((await os.file('/shared/example.txt').writeText('hello\n')).outcome, 'accepted');
  assert.equal(await os.file('/shared/example.txt').readText(), 'hello\n');

  // The initial shell account setup is a write; warm it before checking no-fact reads.
  const warm = await os.run('echo ready', { mode: 'commit' });
  assert.equal(warm.ok, true, JSON.stringify(warm));
  const before = app.topicLastOpId('os/desktop');
  const read = await os.run('cat /mnt/shared/example.txt');
  assert.equal(read.ok, true, JSON.stringify(read));
  assert.equal(read.ephemeral, true);
  assert.equal(read.stdout, 'hello\n');
  assert.equal(app.topicLastOpId('os/desktop'), before);

  const written = await os.run('echo shell > /mnt/shared/shell.txt');
  assert.equal(written.ok, true, JSON.stringify(written));
  assert.equal(written.ephemeral, false);
  assert.notEqual(app.topicLastOpId('os/desktop'), before);
  assert.equal(await os.file('/shared/shell.txt').readText(), 'shell\n');

  const view = await os.run(`echo '${JSON.stringify({ format: 'chronolog-view/v1', root: { type: 'heading', level: 2, text: 'Ready' } })}'`);
  assert.equal(view.ephemeral, true);
  assert.equal(validateChronologView(view.view).ok, true, JSON.stringify(view));
  assert.equal(validateChronologView({ format: 'chronolog-view/v1', root: { type: 'script' } }).ok, false);
  console.log(JSON.stringify({ directVfs: true, ephemeralRead: true, atomicShellWrite: true, validatedView: true }));
} finally {
  await app.close();
}
