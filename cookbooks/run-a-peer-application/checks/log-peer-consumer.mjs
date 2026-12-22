import assert from 'node:assert/strict';
import { join } from 'node:path';
import { NativeBytesStore } from '@chronolog/peer-session/native';
import { hpkeOpenBase, hpkeSealBase, MLDSA65_PUBLIC_KEY_BYTES, MLDSA65_SIGNATURE_BYTES, MLKEM_PUBLIC_KEY_BYTES } from '@chronolog/peer-session';
import {
  buildLogGenesis, createLog, createLogIdentity, createPageObservation, createPseudonym, decodeLogWire,
  encodeLogWire, generateEpochKey, groupEpoch, LogApplicationSession, LogService, notaryPolicy,
  QuickJsSandbox, seedStandardModules,
} from '@chronolog/peer-session/log-service';
import { verifyPageObservation } from '@chronolog/peer-session/proofs';
import { conversationImports } from './peer-conversation.mjs';
import { taskImports } from './peer-task-board.mjs';

const output = process.argv[2];
const bytes = (/** @type {string} */ text) => new TextEncoder().encode(text);
const hex = (/** @type {Uint8Array} */ data) => Buffer.from(data).toString('hex');
/** @param {string} name */
async function device(name) {
  const store = await NativeBytesStore.open(join(output, `${name}.sqlite`));
  const previous = await store.get('contrib/log-identity');
  if (previous !== null) return { store, identity: /** @type {ReturnType<typeof createLogIdentity>} */ (decodeLogWire(new TextDecoder().decode(previous))) };
  const identity = createLogIdentity();
  await store.put('contrib/log-identity', bytes(encodeLogWire(identity)));
  return { store, identity };
}
const alice = await device('alice');
const bob = await device('bob');
const host = new LogService({ identity: createLogIdentity() });
const group = 'a'.repeat(64), personalGroup = 'b'.repeat(64);
const groupKey = generateEpochKey(), personalKey = generateEpochKey();
const pseudonym = createPseudonym();
const { identity: owner } = alice;
const { identity: writer } = bob;
const finality = notaryPolicy(host.identity.publicKeyHex, { slackMs: 1_000, intervalMs: 0 });
const genesis = await createLog(host, {
  creator: owner, finality, grants: [],
  domains: [
    { domain: 'shared', privacy: { content: { group }, author: 'pseudonym', authorTime: 'sealed' }, isDefaultDomain: true, topics: ['conversation', 'tasks'] },
    { domain: 'personal', privacy: { content: { group: personalGroup } }, topics: ['personal'] },
  ],
  initialGroups: [groupEpoch(group, groupKey, 1, [pseudonym.publicKey]), groupEpoch(personalGroup, personalKey)],
  initialAuthority: [{ relation: 'target_policy', target: `keys:${personalGroup}`, inherit: false }],
});
/** @typedef {Awaited<ReturnType<typeof LogApplicationSession.open>>} App */
/** @typedef {Awaited<ReturnType<typeof device>>} Device */
const open = (/** @type {Device} */ device, /** @type {Partial<Parameters<typeof LogApplicationSession.open>[0]>} */ options = {}) => LogApplicationSession.open({ host, genesis, ...device, syncIntervalMs: 0, ...options });
const a = await open(alice);
let b, reopened, warmDevice;
/** @typedef {import('@chronolog/peer-session').JsonValue} JsonValue */
const update = (/** @type {string} */ topic, /** @type {string} */ command, /** @type {JsonValue} */ input) => ({ topic, command, input: { command, arguments: input } });
const submit = (/** @type {App} */ app, /** @type {string} */ topic, /** @type {string} */ command, /** @type {JsonValue} */ input, /** @type {string} */ operationId) => app.submit({ updates: [update(topic, command, input)], operationId });
const query = (/** @type {App} */ app, /** @type {string} */ topic, /** @type {string} */ name) => app.query(topic, { query: name, arguments: null });
/** What the conversation program answers. */
const conversation = async (/** @type {App} */ app) =>
  /** @type {{ messages: { text: string }[] }} */ (await query(app, 'personal', 'conversation'));
/** @param {ReturnType<App['submit']>} pending */
async function accepted(pending) {
  const operation = await pending;
  const result = await operation.materialized();
  assert.equal(result.outcome, 'accepted', result.rejectionCode ?? undefined);
  return operation;
}
const final = (/** @type {Awaited<ReturnType<App['submit']>>} */ operation) => operation.finalized({ signal: AbortSignal.timeout(20_000) });

try {
  for (const identity of [owner, writer]) {
    assert.equal(identity.publicKey.length, MLDSA65_PUBLIC_KEY_BYTES);
    assert.equal(identity.wrapPublicKey.length, MLKEM_PUBLIC_KEY_BYTES);
    assert.equal(identity.publicKeyHex, hex(identity.publicKey));
  }
  for (const length of [31, 33]) assert.throws(() => createLogIdentity({ signingSeed: new Uint8Array(length) }));
  for (const length of [63, 65]) assert.throws(() => createLogIdentity({ wrapSeed: new Uint8Array(length) }));
  for (const publicKeyHex of [owner.publicKeyHex.slice(0, 64), owner.publicKeyHex.toUpperCase(), 'zz' + owner.publicKeyHex.slice(2)]) {
    await assert.rejects(async () => buildLogGenesis({ creator: { ...owner, publicKeyHex } }), /GENESIS_CREATOR_KEY_INVALID/);
  }
  const message = bytes('packed recipient binding');
  const context = bytes('contrib/packed-peer/v1');
  const box = await hpkeSealBase(owner.wrapPublicKey, message, context, context);
  assert.deepEqual(await hpkeOpenBase(owner.wrapSecretKey, owner.wrapPublicKey, box.encapsulatedKey, box.ciphertext, context, context), message);
  await assert.rejects(hpkeOpenBase(writer.wrapSecretKey, writer.wrapPublicKey, box.encapsulatedKey, box.ciphertext, context, context));
  await assert.rejects(hpkeSealBase(new Uint8Array(32), message, context, context));

  a.session.setGroupKey(group, 1, groupKey, pseudonym.seed);
  a.session.setGroupKey(personalGroup, 1, personalKey);
  await a.caughtUp();
  const imports = { ...await seedStandardModules(a.cas) };
  for (const [name, source] of Object.entries({ ...conversationImports, ...taskImports })) {
    imports[name] = `cas:sha256-${await a.cas.put(bytes(source), [], 'public')}`;
  }
  for (const [domain, topic, module] of [
    ['shared', 'conversation', 'app/conversation'], ['shared', 'tasks', 'app/tasks'], ['personal', 'personal', 'app/conversation'],
  ]) await a.bindTopic({ domain, topic, module: imports[module], imports });
  await a.admitMember({ principalHex: writer.publicKeyHex, role: 'writer', wrapKeyHex: hex(writer.wrapPublicKey) });
  await a.caughtUp();
  b = await open(bob, { checkpoints: { trust: 'none' } });
  await b.caughtUp();
  assert.equal(b.holdsGroup(group), true);
  assert.equal(b.holdsGroup(personalGroup), false);
  await accepted(submit(a, 'personal', 'postMessage', { text: 'Owner only' }, 'private-message'));
  await a.caughtUp();
  await b.caughtUp();
  assert.equal((await conversation(a)).messages[0].text, 'Owner only');
  assert.deepEqual((await conversation(b)).messages, []);

  const schema = await accepted(submit(a, 'tasks', 'initializeTaskBoard', null, 'schema'));
  assert.equal((await final(schema)).outcome, 'accepted');
  const added = await accepted(submit(a, 'tasks', 'addTask', { taskId: 'shared', title: 'Review the evidence' }, 'add'));
  assert.equal((await final(added)).outcome, 'accepted');
  await b.caughtUp();
  const claims = await Promise.all([
    submit(a, 'tasks', 'claimTask', { taskId: 'shared' }, 'alice-claim'),
    submit(b, 'tasks', 'claimTask', { taskId: 'shared' }, 'bob-claim'),
  ]);
  const outcomes = await Promise.all(claims.map(final));
  assert.deepEqual(outcomes.map(outcome => outcome.outcome).sort(), ['accepted', 'rejected']);
  await Promise.all([a.caughtUp(), b.caughtUp()]);
  const winningIndex = outcomes.findIndex(outcome => outcome.outcome === 'accepted');
  const winner = [owner, writer][winningIndex];
  const winningApp = [a, b][winningIndex];
  const losingApp = [a, b][1 - winningIndex];
  const winningClaim = claims[winningIndex];
  assert.deepEqual(await query(a, 'tasks', 'board'), [{ id: 'shared', title: 'Review the evidence', claimant: winner.publicKeyHex, status: 'open' }]);
  const beforeRetry = await winningApp.exportHistory({ factIds: [winningClaim.id] });
  assert.equal(beforeRetry.facts.length, 1);
  assert.equal(beforeRetry.facts[0].fact.signature.length, MLDSA65_SIGNATURE_BYTES);
  const entries = beforeRetry.runs.flatMap(run => run.entries);
  assert.equal(entries.length, 1);
  const envelope = entries[0].encryptedEnvelope;
  assert(envelope, 'The exported entry carries its encrypted envelope');
  assert.equal(envelope.author, null);
  assert.equal(envelope.mailboxKey?.length, MLDSA65_PUBLIC_KEY_BYTES);
  assert.equal(envelope.mailboxTag?.length, MLDSA65_SIGNATURE_BYTES);
  assert.equal((await winningApp.operations.retry(winningClaim.operationId))?.id, winningClaim.id);
  const afterRetry = await winningApp.exportHistory({ factIds: [winningClaim.id] });
  assert.deepEqual(afterRetry.facts, beforeRetry.facts);
  assert.deepEqual(afterRetry.runs, beforeRetry.runs);

  const before = losingApp.revision.digest;
  const preview = await losingApp.simulate({ updates: [update('tasks', 'finishTask', { taskId: 'shared' })] });
  assert.deepEqual(preview.outcomes.map(outcome => outcome.outcome), ['rejected']);
  assert.equal(losingApp.revision.digest, before);
  const wrongSigner = await submit(losingApp, 'tasks', 'finishTask', { taskId: 'shared' }, 'wrong-signer');
  assert.equal((await final(wrongSigner)).outcome, 'rejected');
  const finish = await accepted(submit(winningApp, 'tasks', 'finishTask', { taskId: 'shared' }, 'finish'));
  assert.equal((await final(finish)).outcome, 'accepted');
  await Promise.all([a.caughtUp(), b.caughtUp()]);
  const board = await query(b, 'tasks', 'board');
  assert.deepEqual(board, [{ id: 'shared', title: 'Review the evidence', claimant: winner.publicKeyHex, status: 'done' }]);
  assert.deepEqual(await query(a, 'tasks', 'board'), board);

  const projection = { kind: /** @type {const} */ ('query'), topic: 'tasks', input: { query: 'board', arguments: null } };
  const prepare = (/** @type {App} */ app) => app.observations.prepare({ domain: 'shared', projection });
  const statement = await prepare(a);
  const [verified, expected] = await Promise.all([verifyPageObservation(statement), verifyPageObservation(await prepare(b))]);
  assert.equal(verified.source, genesis.logId);
  assert.equal(verified.domain, 'shared');
  assert.deepEqual(verified.projection, expected.projection);
  assert.deepEqual(verified.coverage, expected.coverage);
  assert.deepEqual(verified.result, { present: true, value: board });
  const omitted = structuredClone(statement);
  Object.assign(omitted.certificate, { result: { present: true, value: [] } });
  await assert.rejects(verifyPageObservation(omitted), /PAGE_OBSERVATION_STATEMENT_MISMATCH/u);
  const sandbox = new QuickJsSandbox();
  try {
    const facts = a.session.heldFacts('shared');
    const authority = a.session.heldFacts('authority');
    assert.ok(authority?.length && facts?.length);
    const changed = facts[0].signature.slice();
    changed[Math.floor(changed.length / 2)] ^= 1;
    for (const signature of [changed, new Uint8Array(64)]) {
      await assert.rejects(createPageObservation({
        genesis, domain: 'shared', projection, authority, facts: [{ ...facts[0], signature }, ...facts.slice(1)],
        programCas: a.cas, sandbox,
      }), /PAGE_OBSERVATION_FACT_SIGNATURE/u);
    }
  } finally { sandbox.dispose(); }

  await a.grant({ subject: writer.publicKeyHex, role: 'reader', target: `keys:${personalGroup}` });
  await a.caughtUp();
  await b.caughtUp();
  assert.equal(b.holdsGroup(personalGroup), true);
  assert.equal((await conversation(b)).messages[0].text, 'Owner only');
  await a.revokeGrant({ subject: writer.publicKeyHex, role: 'reader', target: `keys:${personalGroup}` });
  await a.caughtUp();
  const newPrivate = await accepted(submit(a, 'personal', 'postMessage', { text: 'After removal' }, 'after-removal'));
  assert.equal((await final(newPrivate)).outcome, 'accepted');
  await b.caughtUp();
  assert.equal(b.holdsGroup(personalGroup), false);
  assert.deepEqual((await conversation(b)).messages.map(message => message.text), ['Owner only']);

  const root = a.revision.stateRoot;
  await a.close();
  await alice.store.close();
  warmDevice = await device('alice');
  assert.equal(warmDevice.identity.publicKeyHex, owner.publicKeyHex);
  assert.deepEqual(warmDevice.identity.wrapPublicKey, owner.wrapPublicKey);
  reopened = await open(warmDevice);
  reopened.setOnline(false);
  assert.deepEqual(await query(reopened, 'tasks', 'board'), board);
  assert.equal(reopened.revision.stateRoot, root);
  console.log(JSON.stringify({ logId: genesis.logId, stateRoot: root, claimsConverged: true, exactSignedRetry: true, certifiedQuery: true, groupRemovalForwardSecret: true, reopened: true }));
} finally {
  await Promise.allSettled([a.close(), b?.close(), reopened?.close()]);
  await Promise.allSettled([alice.store.close(), bob.store.close(), warmDevice?.store.close()]);
}
