import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createApplicationSession, createLogGenesis, decodeEncryptedEnvelope, decodeSignedOperation, verifySignedOperation,
  exportSigningIdentity, importSigningIdentity, importSigningPrivateKey, generateMlKemKeyPair,
  hpkeSealBase, hpkeOpenBase, hexToBytes, MLDSA65_PUBLIC_KEY_BYTES, MLDSA65_SIGNATURE_BYTES, MLKEM_PUBLIC_KEY_BYTES } from '@chronolog/peer-session';
import { replayBlindHostControl, createReplaySqliteDriver } from '@chronolog/peer-session/kernel';
import { openNativeDevice } from '@chronolog/peer-session/native';
import { conversationImports, conversationTopics } from './peer-conversation.mjs';
import { taskBoard, taskTopics, taskImports } from './peer-task-board.mjs';
import { captureReviewedQueries, verifyReviewedQueries } from './peer-query-witness.mjs';

const output = process.argv[2];
const path = name => join(output, name + '.sqlite');
const seed = (device, administrator = false) => ({
  publicKey: device.identity.publicKey, wrapKey: device.wrapKey.publicKey,
  reader: true, writer: true, administrator,
});
const a = await openNativeDevice({ path: path('alice'), create: true });
const b = await openNativeDevice({ path: path('bob'), create: true });
const aliceKey = a.identity.publicKey;
const aliceWrapKey = a.wrapKey.publicKey;
const bobKey = b.identity.publicKey;
assert.equal(aliceKey.length, MLDSA65_PUBLIC_KEY_BYTES * 2);
assert.equal(bobKey.length, MLDSA65_PUBLIC_KEY_BYTES * 2);
assert.equal(a.wrapKey.publicKey.length, MLKEM_PUBLIC_KEY_BYTES * 2);
assert.equal(b.wrapKey.publicKey.length, MLKEM_PUBLIC_KEY_BYTES * 2);
for (const device of [a, b]) {
  assert.match(device.identity.publicKey, new RegExp(`^[a-f0-9]{${MLDSA65_PUBLIC_KEY_BYTES * 2}}$`, 'u'));
  assert.match(device.wrapKey.publicKey, new RegExp(`^[a-f0-9]{${MLKEM_PUBLIC_KEY_BYTES * 2}}$`, 'u'));
}
// Full-size but mismatched private material must fail, as must malformed seeds.
const retainedIdentity = await exportSigningIdentity(a.identity);
await assert.rejects(importSigningIdentity({ ...retainedIdentity, publicKey: bobKey }), /AUTHORITY_SIGNER_MISMATCH/);
for (const length of [31, 33]) {
  await assert.rejects(importSigningPrivateKey(new Uint8Array(length)));
  assert.throws(() => generateMlKemKeyPair(new Uint8Array(length)));
}
for (const publicKey of [aliceKey.slice(0, 64), aliceKey.toUpperCase(), 'zz' + aliceKey.slice(2)]) {
  await assert.rejects(importSigningIdentity({ ...retainedIdentity, publicKey }), /AUTHORITY_HEX_INVALID/);
  await assert.rejects(createLogGenesis({ creator: { ...seed(a, true), publicKey } }), /GENESIS_MEMBER_SIGNING_KEY_INVALID/);
  await assert.rejects(createLogGenesis({ creator: seed(a, true), members: [{ ...seed(b), publicKey }] }), /GENESIS_MEMBER_SIGNING_KEY_INVALID/);
}
for (const wrapKey of [a.wrapKey.publicKey.slice(0, 64), a.wrapKey.publicKey.toUpperCase(), 'zz' + a.wrapKey.publicKey.slice(2)]) {
  await assert.rejects(createLogGenesis({ creator: { ...seed(a, true), wrapKey } }), /GENESIS_MEMBER_WRAP_KEY_INVALID/);
}
const message = new TextEncoder().encode('packed recipient binding');
const context = new TextEncoder().encode('contrib/packed-peer/v1');
const sealed = await hpkeSealBase(hexToBytes(a.wrapKey.publicKey), message, context, context);
assert.deepEqual(await hpkeOpenBase(a.wrapKey.privateKey, hexToBytes(a.wrapKey.publicKey), sealed.encapsulatedKey, sealed.ciphertext, context, context), message);
await assert.rejects(hpkeOpenBase(b.wrapKey.privateKey, hexToBytes(b.wrapKey.publicKey), sealed.encapsulatedKey, sealed.ciphertext, context, context));
await assert.rejects(hpkeSealBase(new Uint8Array(32), message, context, context));
const created = await createLogGenesis({
  creator: seed(a, true), members: [seed(b)], privateLog: true,
  imports: { ...conversationImports, ...taskImports },
  topics: { ...conversationTopics, ...taskTopics, groups: { module: 'chronolog/groups', export: 'privateGroups' } },
  // Omitting minSuite still requires ML-KEM-768; metadata protections are independent.
  keysPolicy: { hideEnvelopeAuthor: true, paddingBucketBytes: 1024 },
  seals: { reducers: ['conversation'] },
});
const options = { definition: taskBoard, genesis: created.genesisBytes, casNodes: created.casNodes };
const sessions = [];
try {
  const alice = await createApplicationSession({ ...options, device: a });
  sessions.push(alice);
  assert.equal(alice.topic('$keys').groups.default.policy.minSuite, 'hpke-mlkem768-aes256gcm');
  const bob = await createApplicationSession({ ...options, device: b });
  sessions.push(bob);
  const submit = (session, command, input, operationId, time) =>
    session.command(command, input, { operationId, authorTimestampMs: BigInt(time) });
  const accepted = async operation => {
    const { outcome, rejectionCode } = await operation.materialized();
    assert.equal(outcome, 'accepted', rejectionCode ?? undefined);
  };
  const { operation: rotation } = await alice.rotateEpoch({ authorTimestampMs: 1n });
  await accepted(rotation);
  await accepted(await submit(alice, 'initializeTaskBoard', null, 'schema', 10));
  await accepted(await submit(alice, 'addTask', { taskId: 'shared', title: 'Review the evidence' }, 'task', 20));
  const initialFacts = await alice.exportFacts();
  assert.equal(initialFacts.encryptedEnvelopes.length, 2);
  for (const raw of initialFacts.encryptedEnvelopes) {
    const envelope = decodeEncryptedEnvelope(raw);
    assert.ok(envelope.author.every(byte => byte === 0));
    assert.equal(envelope.mailboxTag.length, MLDSA65_SIGNATURE_BYTES);
    assert.equal(envelope.ciphertext.length % 1024, 16);
  }
  await bob.mergeFacts(initialFacts);
  assert.equal(bob.hasEpochKey(0), true);

  const late = await submit(alice, 'claimTask', { taskId: 'shared' }, 'alice-claim', 40);
  const early = await submit(bob, 'claimTask', { taskId: 'shared' }, 'bob-claim', 30);
  await accepted(late);
  await accepted(early);
  await accepted(await submit(alice, 'postMessage', { text: 'From Alice' }, 'alice-message', 50));
  await accepted(await submit(bob, 'postMessage', { text: 'From Bob' }, 'bob-message', 45));

  await alice.mergeFacts(await bob.exportFacts());
  await bob.mergeFacts(await alice.exportFacts());
  assert.equal((await alice.inspectOperation(late.id)).materialized.outcome, 'rejected');
  const beforeRetry = await alice.exportFacts();
  const retainedClaim = beforeRetry.encryptedEnvelopes.find(raw =>
    Buffer.from(decodeEncryptedEnvelope(raw).opId).toString('hex') === late.id);
  assert.ok(retainedClaim, 'The original encrypted claim is retained before retry');
  assert.equal((await alice.operations.retry('alice-claim')).id, late.id);
  const afterRetry = await alice.exportFacts();
  const retriedClaim = afterRetry.encryptedEnvelopes.filter(raw =>
    Buffer.from(decodeEncryptedEnvelope(raw).opId).toString('hex') === late.id);
  assert.equal(retriedClaim.length, 1);
  assert.deepEqual(retriedClaim[0], retainedClaim, 'Retry reuses the exact retained encrypted signed intent');
  assert.deepEqual((await alice.query('board', null)).value, [
    { id: 'shared', title: 'Review the evidence', claimant: bobKey, status: 'open' },
  ]);
  // A dry run evaluates the same pipeline without signing or storing anything.
  const storedBefore = (await alice.exportFacts()).encryptedEnvelopes.length;
  const preview = await alice.simulate({ updates: [{ topic: 'tasks', input: { command: 'finishTask', arguments: { taskId: 'shared' } } }] });
  assert.equal(preview.ok, false);
  assert.equal((await alice.exportFacts()).encryptedEnvelopes.length, storedBefore);
  const wrongSigner = await submit(alice, 'finishTask', { taskId: 'shared' }, 'wrong-signer', 60);
  assert.equal((await wrongSigner.materialized()).outcome, 'rejected');
  await accepted(await submit(bob, 'finishTask', { taskId: 'shared' }, 'finish', 61));
  await alice.mergeFacts(await bob.exportFacts());
  await bob.mergeFacts(await alice.exportFacts());
  assert.equal(alice.revision().stateRoot, bob.revision().stateRoot);

  // Produce from the live owner; verify the exact question and independently captured peer cut.
  const questions = [{ topic: 'tasks', input: { query: 'board', arguments: null } }];
  const reviewed = (await bob.query('board', null)).value;
  const expectedCut = await captureReviewedQueries(bob, []);
  const packet = await captureReviewedQueries(alice, questions);
  const expected = { revision: expectedCut.witness.proposal.revision, queries: questions };
  const verifier = { genesis: created.genesis, cas: bob.cas, sqliteDriver: await createReplaySqliteDriver() };
  const checked = await verifyReviewedQueries(verifier, expected, packet.witness);
  assert.equal(checked.revision, bob.revision().digest);
  assert.deepEqual(checked.queries[0].outcome, { kind: 'value', value: reviewed });
  const omitted = structuredClone(packet.witness);
  omitted.queries[0].outcome = { kind: 'value', value: [] };
  await assert.rejects(verifyReviewedQueries(verifier, expected, omitted), /WITNESS_VERIFICATION_INVALID/);

  // A private log's public checkpoint closes control history, not encrypted application history.
  await accepted(await alice.admission.schedulePolicy({
    effectiveAfterMs: 100n, policy: { kind: 'member-quorum', threshold: 1 }, authorTimestampMs: 70n,
  }));
  await bob.mergeFacts(await alice.exportFacts());
  const confirmed = await submit(alice, 'postMessage', { text: 'Before the frontier' }, 'confirmed', 110);
  await accepted(confirmed);
  const lateOffline = await submit(bob, 'postMessage', { text: 'Late offline' }, 'late-offline', 120);
  await accepted(lateOffline);
  await alice.admission.createCheckpoint({ throughMs: 150n });
  assert.equal(alice.admission.status().closedThroughMs, 150n);
  assert.equal((await confirmed.inspect()).finalized, false);
  await alice.mergeFacts(await bob.exportFacts());
  await bob.mergeFacts(await alice.exportFacts());
  for (const session of [alice, bob]) {
    assert.equal((await session.inspectOperation(lateOffline.id)).excluded, false);
    assert.equal(await session.opOutcome(lateOffline.id), 'accepted');
    assert.deepEqual(session.admission.equivocations(), []);
  }
  assert.equal((await bob.inspectOperation(lateOffline.id)).stored, true);
  assert.equal(alice.revision().stateRoot, bob.revision().stateRoot);

  const { value: { messages } } = await alice.query('conversation', null);
  assert.deepEqual(messages.map(({ author, text }) => ({ author, text })), [
    { author: bobKey, text: 'From Bob' }, { author: aliceKey, text: 'From Alice' },
    { author: aliceKey, text: 'Before the frontier' }, { author: bobKey, text: 'Late offline' },
  ]);

  // Key groups: an envelope group bound to a new topic, and a private row-box group.
  const envelope = await alice.groups.create({
    members: [], topics: { privateNotes: { module: 'app/conversation' } }, authorTimestampMs: 200n,
  });
  await accepted(envelope.operation);
  await accepted(await alice.submit({ updates: [{ topic: 'privateNotes', input: { command: 'postMessage', arguments: { text: 'Only Alice' } } }], authorTimestampMs: 210n }));
  const rows = await alice.groups.create({ registry: 'groups', members: [bobKey], authorTimestampMs: 220n });
  await accepted(rows.operation);
  const firstBox = await alice.groups.seal(rows.groupId, { note: 'shared row' }, { registry: 'groups' });
  await bob.mergeFacts(await alice.exportFacts());
  assert.equal(alice.groups.groupOf('privateNotes'), envelope.groupId);
  assert.equal(bob.groups.hasKey(envelope.groupId), false);
  assert.equal(bob.topic('privateNotes'), null);
  assert.ok(!JSON.stringify(bob.topic('$keys')).includes('privateNotes'));
  assert.deepEqual(await bob.groups.unseal(firstBox), { note: 'shared row' });
  const removed = await alice.groups.removeMember(rows.groupId, bobKey, { registry: 'groups', authorTimestampMs: 230n });
  await accepted(removed.operation);
  const laterBox = await alice.groups.seal(rows.groupId, { note: 'after removal' }, { registry: 'groups' });
  await bob.mergeFacts(await alice.exportFacts());
  assert.equal(await bob.groups.unseal(laterBox), null);
  const rootsA = alice.partitionRoots(), rootsB = bob.partitionRoots();
  assert.deepEqual(Object.keys(rootsB).sort(), ['default', 'public']);
  assert.ok(Object.hasOwn(rootsA, envelope.groupId));
  assert.deepEqual(rootsB.public, rootsA.public);
  assert.deepEqual(rootsB.default, rootsA.default);
  const control = await alice.exportPublicControlFacts();
  const verifiedPublicOps = await Promise.all(control.publicOps.map(async raw => {
    const operation = decodeSignedOperation(raw);
    const verified = await verifySignedOperation(operation);
    assert.equal(verified.core.author.length, MLDSA65_PUBLIC_KEY_BYTES);
    assert.equal(operation.signature.length, MLDSA65_SIGNATURE_BYTES);
    return verified;
  }));
  assert.ok(control.publicOps.length > 0);
  const intact = decodeSignedOperation(control.publicOps[0]);
  const mutatedSignature = intact.signature.slice();
  mutatedSignature[Math.floor(mutatedSignature.length / 2)] ^= 1;
  await assert.rejects(verifySignedOperation({ ...intact, signature: mutatedSignature }));
  await assert.rejects(verifySignedOperation({ ...intact, signature: new Uint8Array(64) }));
  const blind = await replayBlindHostControl({
    genesis: created.genesis,
    publicOps: verifiedPublicOps,
    publicCasNodes: control.casNodes,
    evidence: control.evidence,
  });
  assert.deepEqual(blind.topics.$seals, alice.topic('$seals'));
  assert.equal(blind.topics.conversation, undefined);
  assert.equal(blind.admission.closedThroughMs, 150n);
  const root = alice.revision().stateRoot;
  await alice.close();
  const reopenedDevice = await openNativeDevice({ path: path('alice') });
  assert.equal(reopenedDevice.wrapKey.publicKey, aliceWrapKey);
  const reopened = await createApplicationSession({
    device: reopenedDevice, applicationId: created.logId, definition: taskBoard,
  });
  sessions.push(reopened);
  assert.equal(reopened.identity.publicKey, aliceKey);
  assert.deepEqual((await reopened.query('conversation', null)).value.messages, messages);
  assert.equal(reopened.revision().stateRoot, root);
  console.log(JSON.stringify({
    logId: created.logId, stateRoot: root, messages: messages.length, claimsConverged: true,
    simulatedRejection: preview.rejectionCode, controlClosedThroughMs: '150', encryptedLateOfflineAccepted: true,
    envelopeGroup: envelope.groupId, privateGroupRemovalForwardSecret: true, reopened: true,
    signing: 'ML-DSA-65', wrapping: 'hpke-mlkem768-aes256gcm', defaultSuiteRequired: true, exactSignedRetry: true,
    signingPublicKeyBytes: MLDSA65_PUBLIC_KEY_BYTES, mailboxSignatureBytes: MLDSA65_SIGNATURE_BYTES, wrapPublicKeyBytes: MLKEM_PUBLIC_KEY_BYTES, rejectsMismatchedSeedAndRecipient: true, rejectsForgedSignatures: true,
  }));
} finally {
  await Promise.allSettled(sessions.reverse().map(session => session.close()));
  await Promise.allSettled([a.close(), b.close()]);
}
