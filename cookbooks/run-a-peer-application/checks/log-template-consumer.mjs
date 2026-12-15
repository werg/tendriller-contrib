import assert from 'node:assert/strict';
import { bindPageTopics } from '@tendriller/core/log-page';
import { createBuiltinRuntime, createLog, createLogIdentity, DEFAULT_PROGRAM_BUILTINS, LogApplicationSession, LogService, MemoryBytesStore, QuickJsSandbox } from '@chronolog/peer-session/log-service';

const results = {};
const update = (topic, command, input) => ({ topic, command, input: { command, arguments: input } });

async function exercise(name, verify) {
  const { definition, imports, topics } = await import(`./templates/${name}/domain.mjs`);
  const identity = createLogIdentity();
  const host = new LogService({ identity: createLogIdentity() });
  const genesis = await createLog(host, { creator: identity, grants: [], domains: [
    { domain: 'app', isDefaultDomain: true, topics: Object.keys(topics) },
  ] });
  const session = await LogApplicationSession.open({ host, genesis, identity, store: new MemoryBytesStore(), syncIntervalMs: 0 });
  const sandbox = new QuickJsSandbox({ builtins: createBuiltinRuntime() });
  try {
    await session.caughtUp();
    await bindPageTopics(session, { cas: session.cas, imports, topics });
    const bindings = session.session.authority.latest().registers.bindings;
    for (const topic of Object.keys(topics)) assert.ok(bindings.has(topic), `${name}.${topic} must be bound on the log`);
    const descriptions = new Map();
    const descriptors = [...Object.values(definition.commands), ...Object.values(definition.queries)];
    for (const topic of new Set(descriptors.map(descriptor => descriptor.topic))) {
      const binding = bindings.get(topic);
      assert.ok(binding, `${name}.${topic} must be bound on the log`);
      const described = await sandbox.invoke({
        method: 'describe', moduleSpecifier: binding.module, exportName: binding.exportName,
        logId: genesis.logId, imports: binding.imports, builtins: Object.keys(binding.builtins).length ? binding.builtins : DEFAULT_PROGRAM_BUILTINS, config: binding.config,
        state: null, payload: null, executionState: null, publicOnly: true, topics: {},
        cas: session.cas, casPartition: 'public', readOnly: true,
        maxMemoryBytes: 32 * 1024 * 1024, maxFuel: 100_000,
      });
      assert.equal(described.ok, true, JSON.stringify(described));
      descriptions.set(topic, described.value);
    }
    for (const [kind, descriptors] of [['command', definition.commands], ['query', definition.queries]]) {
      for (const [friendlyName, descriptor] of Object.entries(descriptors)) {
        assert.equal(typeof descriptor.topic, 'string');
        assert.equal(typeof descriptor[kind], 'string');
        assert.equal('prepare' in descriptor, false);
        assert.equal('read' in descriptor, false);
        const entries = descriptions.get(descriptor.topic)[kind === 'command' ? 'commands' : 'queries'];
        const advertised = entries.find(entry => entry.name === descriptor[kind]);
        assert.ok(advertised, `${name}.${friendlyName} is missing from its pinned program`);
        assert.deepEqual(advertised.input, descriptor.input, `${name}.${friendlyName} uses a different pinned schema`);
      }
    }
    const accepted = async (command, input) => {
      const route = definition.commands[command];
      assert.ok(route, `${name} does not declare ${command}`);
      const operation = await session.submit({ updates: [update(route.topic, route.command, input)] });
      const result = await operation.materialized();
      assert.equal(result.outcome, 'accepted', `${name}.${command}: ${result.rejectionCode}`);
      await session.caughtUp();
      return operation;
    };
    const rejected = async (topic, command, input) => {
      const before = session.revision.stateRoot;
      const operation = await session.submit({ updates: [update(topic, command, input)] });
      const result = await operation.materialized();
      assert.equal(result.outcome, 'rejected', `${name}.${command} must reject before changing state`);
      assert.equal(session.revision.stateRoot, before);
      return result.rejectionCode;
    };
    const query = (name, input = null) => {
      const route = definition.queries[name];
      return session.query(route.topic, { query: route.query, arguments: input });
    };
    await verify({ session, identity, definition, accepted, rejected, query });
    results[name] = { pinnedCommands: Object.keys(definition.commands).length,
      pinnedQueries: Object.keys(definition.queries).length, definitionFree: true, stateRoot: session.revision.stateRoot, passed: true };
  } finally { sandbox.dispose(); await session.close(); }
}

await exercise('inventory', async ({ session, definition, accepted, rejected, query }) => {
  assert.deepEqual((await query('inventory')).stock, []);
  await accepted('initialize', null);
  await accepted('transfer', { transferId: 'move', from: 'source', to: 'destination', units: 3,
    expectedSource: 10, expectedDestination: 0 });
  const inventory = await query('inventory');
  assert.deepEqual(inventory.stock.map(({ id, units }) => ({ id, units })), [
    { id: 'destination', units: 3 }, { id: 'source', units: 7 },
  ]);
  assert.match(await rejected('inventory', 'transfer', { transferId: 'stale', from: 'source', to: 'destination',
    units: 3, expectedSource: 10, expectedDestination: 0 }), /^source_changed(?:$|: )/u);
  await rejected('inventory', 'setUnits', { id: 'source', units: -1, expectedUnits: 7 });
  assert.deepEqual((await query('inventory')).stock, inventory.stock);
  const before = session.revision.digest;
  const simulation = await session.simulate({ updates: [update('inventory', definition.commands.setUnits.command,
    { id: 'source', units: 8, expectedUnits: 7 })] });
  assert.deepEqual(simulation.outcomes.map(outcome => outcome.outcome), ['accepted']);
  assert.equal(session.revision.digest, before);
  assert.deepEqual((await query('inventory')).stock, inventory.stock);
});

await exercise('decision-log', async ({ accepted, rejected, query }) => {
  await accepted('upsert', { id: 'architecture', title: 'Pinned programs', context: 'One source of meaning' });
  await accepted('setStatus', { id: 'architecture', status: 'accepted' });
  assert.equal((await query('list')).decisions[0].status, 'accepted');
  await rejected('decisions', 'set_status', { id: 'architecture', status: 'invented-status' });
  await rejected('decisions', 'upsert', { id: 'corrupt', title: { injected: true } });
  assert.equal((await query('list')).decisions.length, 1);
  await accepted('remove', { id: 'architecture' });
  assert.deepEqual((await query('list')).decisions, []);
});

await exercise('habit-tracker', async ({ accepted, rejected, query }) => {
  await accepted('addHabit', { id: 'walk', name: 'Walk outside' });
  await accepted('toggle', { habitId: 'walk', day: '2026-12-05', done: true });
  const board = await query('board');
  assert.equal(board.habits.length, 1);
  assert.equal(board.checkins.length, 1);
  await rejected('habits', 'toggle', { habitId: 'missing', day: '2026-12-05', done: true });
  await rejected('habits', 'toggle', { habitId: 'walk', day: '2026-02-30', done: true });
  await rejected('habits', 'toggle', { habitId: 'walk', day: '2026-12-06', done: 'yes' });
  assert.deepEqual(await query('board'), board);
  await accepted('archive', { id: 'walk' });
  await rejected('habits', 'toggle', { habitId: 'walk', day: '2026-12-06', done: true });
  assert.equal((await query('board')).habits.length, 0);
});

await exercise('knowledge', async ({ accepted, rejected, query }) => {
  await accepted('initialize', null);
  await accepted('upsertMemory', { id: 'shared', title: 'Replay', body: 'Pinned programs give an exact interpretation.', tags: ['architecture'] });
  await accepted('personalInitialize', null);
  await accepted('personalUpsertMemory', { id: 'personal', title: 'Draft', body: 'An independent declared owner.' });
  assert.deepEqual((await query('overview')).items.map(item => item.id), ['shared']);
  assert.deepEqual((await query('personalOverview')).items.map(item => item.id), ['personal']);
  const search = await query('search', { query: 'interpretation', mode: 'keyword' });
  assert.deepEqual(search.items.map(item => item.id), ['shared']);
  await rejected('memory', 'upsertMemory', { id: 'redirect', title: 'Unexpected route', body: 'No', topic: 'personal' });
  assert.deepEqual((await query('overview')).items.map(item => item.id), ['shared']);
});

await exercise('call', async ({ accepted, rejected, query, identity }) => {
  // Speaker names come from the page roster. The call log records each event's signer.
  await rejected('call', 'callProfileSet', { displayName: 'Ada' });
  await accepted('callTranscriptAppend', { callId: 'review', utteranceId: 'first', seq: 1,
    text: 'Ready to review', startedAtMs: 100, endedAtMs: 200 });
  await accepted('callNoteAdd', { callId: 'review', kind: 'decision', text: 'Keep one owner' });
  const call = await query('callState', { callId: 'review' });
  assert.equal(call.utterances[0].author, identity.publicKeyHex);
  assert.equal(call.notes[0].author, identity.publicKeyHex);
  assert.equal(call.utterances[0].text, 'Ready to review');
  assert.equal(call.notes[0].kind, 'decision');
  await rejected('call', 'callTranscriptAppend', { callId: 'review', utteranceId: 'bad', seq: 2,
    text: 'Invalid interval', startedAtMs: 200, endedAtMs: 100 });
  assert.equal((await query('callTranscript', { callId: 'review' })).length, 1);
});

console.log(JSON.stringify({ templates: results, count: Object.keys(results).length }));
