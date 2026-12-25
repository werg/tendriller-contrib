import assert from 'node:assert/strict';
import { bindPageTopics } from '@tendriller/core/log-page';
import { QuickJsSandbox } from '@chronolog/peer-session/kernel';
import { admitPrincipal, createBuiltinRuntime, createLog, createLogIdentity, DEFAULT_PROGRAM_BUILTINS, LogApplicationSession, LogService, MemoryBytesStore } from '@chronolog/peer-session/log-service';

/** @typedef {import('@chronolog/peer-session').JsonValue} JsonValue */
/** @type {Record<string, { pinnedCommands: number, pinnedQueries: number, definitionFree: boolean, stateRoot: string | undefined, passed: boolean }>} */
const results = {};
const update = (/** @type {string} */ topic, /** @type {string} */ command, /** @type {JsonValue} */ input) => ({ topic, command, input: { command, arguments: input } });

/**
 * @typedef {{ topic: string, command?: string, query?: string, input?: unknown }} Route
 * @typedef {{ id: string, units: number }} Stock
 * @typedef {{ author: string, kind: string, text: string }} CallEntry
 * @typedef {{ stock: Stock[], rows: string[][], decisions: { status: string }[], habits: unknown[], checkins: unknown[],
 *     items: { id: string }[], utterances: CallEntry[], notes: CallEntry[], length: number }} Answer
 *     the fields these checks read, whichever query answered
 * @typedef {{ commands: Record<string, Route & { command: string }>, queries: Record<string, Route & { query: string }> }} Definition
 * @typedef {Awaited<ReturnType<typeof LogApplicationSession.open>>} Session
 * @typedef {{ session: Session, identity: ReturnType<typeof createLogIdentity>, definition: Definition,
 *     host: LogService, genesis: Awaited<ReturnType<typeof createLog>>,
 *     accepted: (command: string, input: JsonValue) => Promise<unknown>,
 *     rejected: (topic: string, command: string, input: JsonValue) => Promise<string | null | undefined>,
 *     query: (name: string, input?: JsonValue) => Promise<Answer> }} Exercise
 * @param {string} name
 * @param {(context: Exercise) => Promise<void>} verify
 */
async function exercise(name, verify) {
  /** @type {{ definition: Definition, imports: NonNullable<Parameters<typeof bindPageTopics>[1]['imports']>,
   *     topics: NonNullable<Parameters<typeof bindPageTopics>[1]['topics']> }} */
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
    const bindings = session.session.authority?.latest().registers.bindings;
    assert.ok(bindings, `${name}: the session holds the log's authority`);
    for (const topic of Object.keys(topics)) assert.ok(bindings.has(topic), `${name}.${topic} must be bound on the log`);
    /** @type {Map<string, Record<'commands' | 'queries', { name: string, input?: unknown }[]>>} */
    const descriptions = new Map();
    const descriptors = [...Object.values(definition.commands), ...Object.values(definition.queries)];
    for (const topic of new Set(descriptors.map(descriptor => descriptor.topic))) {
      const binding = bindings.get(topic);
      assert.ok(binding, `${name}.${topic} must be bound on the log`);
      const described = await sandbox.invoke({
        method: 'describe', moduleSpecifier: binding.module, exportName: binding.exportName,
        logId: genesis.logId, imports: binding.imports, builtins: Object.keys(binding.builtins).length ? binding.builtins : DEFAULT_PROGRAM_BUILTINS, config: /** @type {import('@chronolog/peer-session').JsonValue} */ (binding.config),
        state: null, payload: null, topics: {},
        cas: session.cas, casPartition: 'public', readOnly: true,
        maxMemoryBytes: 32 * 1024 * 1024, maxFuel: 100_000,
      });
      assert.equal(described.ok, true, JSON.stringify(described));
      descriptions.set(topic, /** @type {Record<'commands' | 'queries', { name: string, input?: unknown }[]>} */ (described.value));
    }
    for (const [kind, descriptors] of /** @type {['command' | 'query', Record<string, Route>][]} */ ([['command', definition.commands], ['query', definition.queries]])) {
      for (const [friendlyName, descriptor] of Object.entries(descriptors)) {
        assert.equal(typeof descriptor.topic, 'string');
        assert.equal(typeof descriptor[kind], 'string');
        assert.equal('prepare' in descriptor, false);
        assert.equal('read' in descriptor, false);
        const listed = descriptions.get(descriptor.topic);
        assert.ok(listed, `${name}.${descriptor.topic} was not described`);
        const entries = listed[kind === 'command' ? 'commands' : 'queries'];
        const advertised = entries.find(entry => entry.name === descriptor[kind]);
        assert.ok(advertised, `${name}.${friendlyName} is missing from its pinned program`);
        assert.deepEqual(advertised.input, descriptor.input, `${name}.${friendlyName} uses a different pinned schema`);
      }
    }
    const accepted = async (/** @type {string} */ command, /** @type {JsonValue} */ input) => {
      const route = definition.commands[command];
      assert.ok(route, `${name} does not declare ${command}`);
      const operation = await session.submit({ updates: [update(route.topic, route.command, input)] });
      const result = await operation.materialized();
      assert.equal(result.outcome, 'accepted', `${name}.${command}: ${result.rejectionCode}`);
      await session.caughtUp();
      return operation;
    };
    const topicStateRoot = async (/** @type {Session} */ who, /** @type {string} */ topic) => {
      const view = await who.readView();
      try { return view.topicSource(topic)?.stateRoot ?? null; } finally { view.release(); }
    };
    const rejected = async (/** @type {string} */ topic, /** @type {string} */ command, /** @type {JsonValue} */ input) => {
      const before = await topicStateRoot(session, topic);
      const operation = await session.submit({ updates: [update(topic, command, input)] });
      const result = await operation.materialized();
      assert.equal(result.outcome, 'rejected', `${name}.${command} must reject before changing state`);
      assert.equal(await topicStateRoot(session, topic), before);
      return result.rejectionCode;
    };
    const query = (/** @type {string} */ name, /** @type {JsonValue} */ input = null) => {
      const route = definition.queries[name];
      return /** @type {Promise<Answer>} */ (session.query(route.topic, { query: route.query, arguments: input }));
    };
    await verify({ session, identity, definition, accepted, rejected, query, host, genesis });
    results[name] = { pinnedCommands: Object.keys(definition.commands).length,
      pinnedQueries: Object.keys(definition.queries).length, definitionFree: true, stateRoot: session.revision.stateRoot, passed: true };
  } finally { sandbox.dispose(); await session.close(); }
}

await exercise('inventory', async ({ session, definition, accepted, rejected, query, identity, host, genesis }) => {
  assert.deepEqual((await query('inventory')).stock, []);
  await accepted('initialize', null);
  await accepted('transfer', { transferId: 'move', from: 'source', to: 'destination', units: 3,
    expectedSource: 10, expectedDestination: 0 });
  const inventory = await query('inventory');
  assert.deepEqual(inventory.stock.map(({ id, units }) => ({ id, units })), [
    { id: 'destination', units: 3 }, { id: 'source', units: 7 },
  ]);
  assert.match(await rejected('inventory', 'transfer', { transferId: 'stale', from: 'source', to: 'destination',
    units: 3, expectedSource: 10, expectedDestination: 0 }) ?? '', /^source_changed(?:$|: )/u);
  await rejected('inventory', 'setUnits', { id: 'source', units: -1, expectedUnits: 7 });
  assert.deepEqual((await query('inventory')).stock, inventory.stock);
  const before = session.revision.digest;
  const simulation = await session.simulate({ updates: [update('inventory', definition.commands.setUnits.command,
    { id: 'source', units: 8, expectedUnits: 7 })] });
  assert.deepEqual(simulation.outcomes.map(outcome => outcome.outcome), ['accepted']);
  assert.equal(session.revision.digest, before);
  assert.deepEqual((await query('inventory')).stock, inventory.stock);

  // `bin_grants` decides who may update every bin, so its row-level policies make it administrator-only.
  // The same statement is refused for an ordinary writer and accepted for the administrator: the author's
  // role is the difference, not the route.
  const writer = createLogIdentity();
  await admitPrincipal(host, genesis.logId, { admitter: identity, principalHex: writer.publicKeyHex, role: 'writer' });
  const member = await LogApplicationSession.open({ host, genesis, identity: writer, store: new MemoryBytesStore(), syncIntervalMs: 0 });
  try {
    const submit = async (/** @type {Session} */ who, /** @type {string} */ command, /** @type {JsonValue} */ input) => {
      const operation = await who.submit({ updates: [update('inventory', definition.commands[command].command, input)] });
      const result = await operation.materialized();
      await Promise.all([session.caughtUp(), member.caughtUp()]);
      return result;
    };
    const refused = async (/** @type {string} */ command, /** @type {JsonValue} */ input, /** @type {RegExp} */ code) => {
      const viewBefore = await member.readView();
      const root = viewBefore.topicSource('inventory')?.stateRoot ?? null;
      viewBefore.release();
      const result = await submit(member, command, input);
      assert.equal(result.outcome, 'rejected', `${command} by an ordinary writer must be refused (${code.source})`);
      assert.match(result.rejectionCode ?? '', code);
      const viewAfter = await member.readView();
      const afterRoot = viewAfter.topicSource('inventory')?.stateRoot ?? null;
      viewAfter.release();
      assert.equal(afterRoot, root, `${command} must not change state`);
    };
    const grantees = async () => (await query('sql', { sql: 'SELECT grantee FROM bin_grants ORDER BY grantee' })).rows.map(([grantee]) => grantee);
    const forged = { sql: "INSERT INTO bin_grants(grantee, granted_by) VALUES ('forged', actor())" };
    const bin = { id: 'source', units: 9, expectedUnits: 7 };
    await member.caughtUp();
    await session.caughtUp();
    assert.deepEqual(await grantees(), []);

    // An ordinary writer's insert into bin_grants is refused, so the writer cannot grant itself the administrator's bins...
    await refused('runUserDdl', forged, /^rls_denied:bin_grants:insert(?:$|: )/u);
    await refused('grantBinWrites', { publicKey: member.id }, /^admin_required$/u);
    await refused('setUnits', bin, /^rls_denied:inventory:update(?:$|: )/u);
    assert.deepEqual(await grantees(), []);

    // ...while the administrator's identical insert is accepted.
    assert.equal((await submit(session, 'runUserDdl', forged)).outcome, 'accepted');
    assert.deepEqual(await grantees(), ['forged']);

    // Updating or deleting a grant is administrator-only too.
    await refused('runUserDdl', { sql: "UPDATE bin_grants SET granted_by = 'writer' WHERE grantee = 'forged'" }, /^rls_denied:bin_grants:update(?:$|: )/u);
    await refused('runUserDdl', { sql: "DELETE FROM bin_grants WHERE grantee = 'forged'" }, /^rls_denied:bin_grants:delete(?:$|: )/u);
    assert.deepEqual(await grantees(), ['forged']);

    // The administrator's grant is what opens the bin to the writer, and it records who granted.
    assert.equal((await submit(session, 'grantBinWrites', { publicKey: member.id })).outcome, 'accepted');
    assert.deepEqual((await query('sql', { sql: 'SELECT granted_by FROM bin_grants WHERE grantee = ?', params: [member.id] })).rows,
      [[session.id]]);
    assert.equal((await submit(member, 'setUnits', bin)).outcome, 'accepted');
    assert.equal((await query('inventory')).stock.find(item => item.id === 'source')?.units, 9);
  } finally { await member.close(); }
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

await exercise('call', async ({ session, accepted, rejected, query }) => {
  // Speaker names come from the page roster. The call log records each event's signer.
  await rejected('call', 'callProfileSet', { displayName: 'Ada' });
  await accepted('callTranscriptAppend', { callId: 'review', utteranceId: 'first', seq: 1,
    text: 'Ready to review', startedAtMs: 100, endedAtMs: 200 });
  await accepted('callNoteAdd', { callId: 'review', kind: 'decision', text: 'Keep one owner' });
  const call = await query('callState', { callId: 'review' });
  assert.equal(call.utterances[0].author, session.id);
  assert.equal(call.notes[0].author, session.id);
  assert.equal(call.utterances[0].text, 'Ready to review');
  assert.equal(call.notes[0].kind, 'decision');
  await rejected('call', 'callTranscriptAppend', { callId: 'review', utteranceId: 'bad', seq: 2,
    text: 'Invalid interval', startedAtMs: 200, endedAtMs: 100 });
  assert.equal((await query('callTranscript', { callId: 'review' })).length, 1);
});

console.log(JSON.stringify({ templates: results, count: Object.keys(results).length }));
