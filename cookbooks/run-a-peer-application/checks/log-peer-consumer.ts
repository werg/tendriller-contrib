import assert from 'node:assert/strict';
import { join } from 'node:path';
import { NativeBytesStore } from '@chronolog/peer-session/native';
import { decodeKernelCbor, encodeKernelCbor, hpkeOpenBase, hpkeSealBase, MLDSA65_PUBLIC_KEY_BYTES, MLDSA65_SIGNATURE_BYTES, MLKEM_PUBLIC_KEY_BYTES } from '@chronolog/peer-session';
import type { JsonValue, KeyHex } from '@chronolog/peer-session';
import {
  buildLogGenesis, createLog, createLogIdentity, createPseudonym, decodeLogWire,
  encodeLogWire, generateEpochKey, groupEpoch, LogApplicationSession, LogService, notaryPolicy,
  seedStandardModules,
} from '@chronolog/peer-session/log-service';
import { checkShown } from '@chronolog/peer-session/shown';
import { conversationImports } from './peer-conversation.ts';
import { taskImports } from './peer-task-board.ts';

type App = Awaited<ReturnType<typeof LogApplicationSession.open>>;
interface Device {
  store: Awaited<ReturnType<typeof NativeBytesStore.open>>;
  identity: ReturnType<typeof createLogIdentity>;
}

const outputArg = process.argv[2];
assert.ok(outputArg, 'Supply output directory as first argument');
const output: string = outputArg;
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const hex = (data: Uint8Array): string => Buffer.from(data).toString('hex');

async function device(name: string): Promise<Device> {
  const store = await NativeBytesStore.open(join(output, `${name}.sqlite`));
  const previous = await store.get('contrib/log-identity');
  if (previous !== null) {
    return { store, identity: decodeLogWire(new TextDecoder().decode(previous)) as ReturnType<typeof createLogIdentity> };
  }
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
const finality = notaryPolicy(host.identity.publicKeyHex, { quietMs: 1_000, intervalMs: 0 });
const genesis = await createLog(host, {
  creator: owner, finality, grants: [],
  domains: [
    { domain: 'shared', privacy: { content: { group }, author: 'pseudonym', authorTime: 'sealed' }, isDefaultDomain: true, topics: ['conversation', 'tasks'] },
    { domain: 'personal', privacy: { content: { group: personalGroup } }, topics: ['personal'] },
  ],
  initialGroups: [groupEpoch(group, groupKey, [pseudonym.publicKey]), groupEpoch(personalGroup, personalKey)],
  initialAuthority: [{ relation: 'target_policy', target: `keys:${personalGroup}`, inherit: false }],
});

const open = (dev: Device, options: Partial<Parameters<typeof LogApplicationSession.open>[0]> = {}) =>
  LogApplicationSession.open({ host, genesis, ...dev, syncIntervalMs: 0, ...options });
const a = await open(alice);
let b: App | undefined;
let reopened: App | undefined;
let warmDevice: Device | undefined;

const update = (topic: string, command: string, input: JsonValue) => ({ topic, command, input: { command, arguments: input } });
const submit = (app: App, topic: string, command: string, input: JsonValue, operationId: string) =>
  app.submit({ updates: [update(topic, command, input)], operationId });
const query = (app: App, topic: string, name: string) => app.query(topic, { query: name, arguments: null });
/** What the conversation program answers. */
const conversation = async (app: App) => (await query(app, 'personal', 'conversation')) as { messages: { text: string }[] };

async function accepted(pending: ReturnType<App['submit']>) {
  const operation = await pending;
  const result = await operation.materialized();
  assert.equal(result.outcome, 'accepted', result.rejectionCode ?? undefined);
  return operation;
}
const final = (operation: Awaited<ReturnType<App['submit']>>) => operation.finalized({ signal: AbortSignal.timeout(20_000) });

try {
  for (const identity of [owner, writer]) {
    assert.equal(identity.publicKey.length, MLDSA65_PUBLIC_KEY_BYTES);
    assert.equal(identity.wrapPublicKey.length, MLKEM_PUBLIC_KEY_BYTES);
    assert.equal(identity.publicKeyHex, hex(identity.publicKey));
  }
  for (const length of [31, 33]) assert.throws(() => createLogIdentity({ signingSeed: new Uint8Array(length) }));
  for (const length of [63, 65]) assert.throws(() => createLogIdentity({ wrapSeed: new Uint8Array(length) }));
  for (const publicKeyHex of [owner.publicKeyHex.slice(0, 64), owner.publicKeyHex.toUpperCase(), 'zz' + owner.publicKeyHex.slice(2)]) {
    await assert.rejects(async () => buildLogGenesis({ creator: { ...owner, publicKeyHex: publicKeyHex as KeyHex } }), /GENESIS_CREATOR_KEY_INVALID/);
  }
  const message = bytes('packed recipient binding');
  const context = bytes('contrib/packed-peer/v1');
  const box = await hpkeSealBase(owner.wrapPublicKey, message, context, context);
  assert.deepEqual(await hpkeOpenBase(owner.wrapSecretKey, owner.wrapPublicKey, box.encapsulatedKey, box.ciphertext, context, context), message);
  await assert.rejects(hpkeOpenBase(writer.wrapSecretKey, writer.wrapPublicKey, box.encapsulatedKey, box.ciphertext, context, context));
  await assert.rejects(hpkeSealBase(new Uint8Array(32), message, context, context));

  a.session.setGroupKey(group, groupKey, pseudonym.seed);
  a.session.setGroupKey(personalGroup, personalKey);
  await a.caughtUp();
  const imports: Record<string, string> = { ...await seedStandardModules(a.cas) };
  for (const [name, source] of Object.entries({ ...conversationImports, ...taskImports })) {
    imports[name] = `cas:sha256-${await a.cas.put(bytes(source), [], 'public')}`;
  }
  for (const [domain, topic, module] of [
    ['shared', 'conversation', 'app/conversation'], ['shared', 'tasks', 'app/tasks'], ['personal', 'personal', 'app/conversation'],
  ] as const) {
    const moduleRef = imports[module];
    assert.ok(moduleRef, `Missing CAS module for ${module}`);
    await a.bindTopic({ domain, topic, module: moduleRef, imports });
  }
  await a.admitMember({ principalHex: writer.publicKeyHex, role: 'writer', wrapKeyHex: hex(writer.wrapPublicKey) });
  await a.caughtUp();
  b = await open(bob, { checkpoints: { trust: 'none' } });
  await b.caughtUp();
  assert.equal(b.holdsGroup(group), true);
  assert.equal(b.holdsGroup(personalGroup), false);
  await accepted(submit(a, 'personal', 'postMessage', { text: 'Owner only' }, 'private-message'));
  await a.caughtUp();
  await b.caughtUp();
  assert.equal((await conversation(a)).messages[0]?.text, 'Owner only');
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
  assert.ok(winner && winningApp && losingApp && winningClaim, 'Exactly one claim must win');
  assert.deepEqual(await query(a, 'tasks', 'board'), [{ id: 'shared', title: 'Review the evidence', claimant: winner.id, status: 'open' }]);
  const beforeRetry = await winningApp.exportHistory({ factIds: [winningClaim.id] });
  assert.equal(beforeRetry.facts.length, 1);
  const [firstFact] = beforeRetry.facts;
  assert.ok(firstFact);
  assert.equal(firstFact.domain, 'shared');
  assert.ok(firstFact.entry instanceof Uint8Array && firstFact.entry.length > MLDSA65_SIGNATURE_BYTES);
  const entries = beforeRetry.runs.flatMap(run => run.entries);
  assert.equal(entries.length, 1);
  const [firstEntry] = entries;
  assert.ok(firstEntry);
  assert.equal(firstEntry.id.length, 64);
  assert.notEqual(firstEntry.id, winningClaim.id);
  assert.equal(firstEntry.at, 0);
  assert.ok(firstEntry.entry instanceof Uint8Array && firstEntry.entry.length > MLDSA65_SIGNATURE_BYTES);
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
  assert.deepEqual(board, [{ id: 'shared', title: 'Review the evidence', claimant: winner.id, status: 'done' }]);
  assert.deepEqual(await query(a, 'tasks', 'board'), board);

  const shownA = await a.show('shared', [{ path: ['topic', 'tasks'], taker: null }]);
  assert.ok(shownA && shownA.rows.length === 1);
  const [part] = shownA.rows;
  assert.ok(part);
  const packShown = (row: typeof part) => encodeKernelCbor([['shown/0', row.of, row.root, row.word, row.rows.map(r => [r.path, r.taker]), row.proof], shownA.keys]);
  const verified = checkShown(packShown(part), null);
  assert.equal(verified.given.rows.length, 1);
  assert.notEqual(verified.given.rows[0]?.found, false);
  await a.publishCheckpoint('shared');
  await b.caughtUp();
  const shownB = await b.show('shared', [{ path: ['topic', 'tasks'], taker: null }]);
  assert.ok(shownB && shownB.rows.length === 1);
  assert.deepEqual(shownB.rows[0]?.root, part.root);
  const badProof = part.proof.slice();
  assert.ok(badProof.length > 0);
  badProof[badProof.length - 1] = (badProof[badProof.length - 1] ?? 0) ^ 1;
  assert.throws(() => checkShown(packShown({ ...part, proof: badProof }), null), /shown:proof/u);
  const badRoot = part.root.slice();
  assert.ok(badRoot.length > 0);
  badRoot[0] = (badRoot[0] ?? 0) ^ 1;
  assert.throws(() => checkShown(packShown({ ...part, root: badRoot }), null), /shown:word/u);
  const heldEntries = a.session.heldEntries('shared');
  assert.ok(heldEntries?.length && decodeKernelCbor(encodeKernelCbor(heldEntries.length)) === heldEntries.length);

  await a.grant({ subject: writer.publicKeyHex, role: 'reader', target: `keys:${personalGroup}` });
  await a.caughtUp();
  await b.caughtUp();
  assert.equal(b.holdsGroup(personalGroup), true);
  assert.equal((await conversation(b)).messages[0]?.text, 'Owner only');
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
