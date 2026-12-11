import assert from 'node:assert/strict';
import { createApplicationSession, createLogGenesis, openApplicationDevice, applicationCommand } from '@chronolog/peer-session';
import { MemoryBytesStore } from '@chronolog/peer-session/kernel';

const results = {};
async function exercise(name, verify) {
  const { definition, imports, topics } = await import(`./templates/${name}/domain.mjs`);
  for (const [kind, descriptors] of [['command', definition.commands], ['query', definition.queries]]) {
    for (const descriptor of Object.values(descriptors)) {
      assert.equal(typeof descriptor.topic, 'string');
      assert.equal(typeof descriptor[kind], 'string');
      assert.equal('prepare' in descriptor, false);
      assert.equal('read' in descriptor, false);
    }
  }
  const device = await openApplicationDevice({ store: new MemoryBytesStore(), create: true });
  let session;
  try {
    const genesis = await createLogGenesis({
      creator: { publicKey: device.identity.publicKey, wrapKey: device.wrapKey.publicKey,
        reader: true, writer: true, administrator: true, publisher: true },
      privateLog: true, imports, topics,
    });
    session = await createApplicationSession({ device, genesis: genesis.genesisBytes,
      casNodes: genesis.casNodes, epochKeys: new Map([[0, genesis.epoch0Key]]) });
    // A hosted client has only the pinned graph: all friendly routes must be discoverable there.
    const described = await session.describe();
    for (const [kind, descriptors, entries] of [
      ['command', definition.commands, described.commands], ['query', definition.queries, described.queries],
    ]) {
      for (const [friendlyName, descriptor] of Object.entries(descriptors)) {
        const route = descriptor[kind];
        const advertised = entries.find(entry => entry.name === `${descriptor.topic}.${route}`)
          ?? entries.find(entry => entry.name === route);
        assert.ok(advertised, `${name}.${friendlyName} is missing from its pinned program`);
        assert.deepEqual(advertised.input, descriptor.input, `${name}.${friendlyName} uses a different pinned schema`);
      }
    }
    const accepted = async (command, input) => {
      const route = definition.commands[command];
      assert.ok(route, `${name} does not declare ${command}`);
      const operation = await session.command(`${route.topic}:${route.command}`, input);
      const result = await operation.materialized();
      assert.equal(result.outcome, 'accepted', `${name}.${command}: ${result.rejectionCode}`);
      return operation;
    };
    const rejected = async (topic, command, input) => {
      const operation = await session.submit({ updates: [{ topic, input: { command, arguments: input } }] });
      const result = await operation.materialized();
      assert.equal(result.outcome, 'rejected', `${name}.${command} must reject before changing state`);
      return result.rejectionCode;
    };
    const query = async (name, input = null) => {
      const route = definition.queries[name];
      return (await session.query(`${route.topic}:${route.query}`, input)).value;
    };
    await verify({ session, definition, accepted, rejected, query });
    results[name] = { pinnedCommands: Object.keys(definition.commands).length,
      pinnedQueries: Object.keys(definition.queries).length, definitionFree: true, stateRoot: session.revision().stateRoot, passed: true };
  } finally { if (session) await session.close(); else await device.close(); }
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
  assert.equal(await rejected('inventory', 'transfer', { transferId: 'stale', from: 'source', to: 'destination',
    units: 3, expectedSource: 10, expectedDestination: 0 }), 'source_changed');
  await rejected('inventory', 'setUnits', { id: 'source', units: -1, expectedUnits: 7 });
  assert.deepEqual((await query('inventory')).stock, inventory.stock);
  const before = session.revision().digest;
  const simulation = await session.simulate({ updates: [applicationCommand(definition.commands.setUnits,
    { id: 'source', units: 8, expectedUnits: 7 })] });
  assert.equal(simulation.ok, true);
  assert.equal(session.revision().digest, before);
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

await exercise('call', async ({ accepted, rejected, query, session }) => {
  // Speaker names come from the page roster. The call log records each event's signer.
  await rejected('call', 'callProfileSet', { displayName: 'Ada' });
  await accepted('callTranscriptAppend', { callId: 'review', utteranceId: 'first', seq: 1,
    text: 'Ready to review', startedAtMs: 100, endedAtMs: 200 });
  await accepted('callNoteAdd', { callId: 'review', kind: 'decision', text: 'Keep one owner' });
  const call = await query('callState', { callId: 'review' });
  assert.equal(call.utterances[0].author, session.identity.publicKey);
  assert.equal(call.notes[0].author, session.identity.publicKey);
  assert.equal(call.utterances[0].text, 'Ready to review');
  assert.equal(call.notes[0].kind, 'decision');
  await rejected('call', 'callTranscriptAppend', { callId: 'review', utteranceId: 'bad', seq: 2,
    text: 'Invalid interval', startedAtMs: 200, endedAtMs: 100 });
  assert.equal((await query('callTranscript', { callId: 'review' })).length, 1);
});

console.log(JSON.stringify({ templates: results, count: Object.keys(results).length }));
