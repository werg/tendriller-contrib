import assert from 'node:assert/strict';
import { createApplicationSession, createLogGenesis } from '@chronolog/peer-session';
import { openDisposableNativeDevice } from '@chronolog/peer-session/native';
import { createCollaborationClient, createCollaborationDefinition } from '@tendriller/core/collaboration';

const author = await openDisposableNativeDevice({});
const observer = await openDisposableNativeDevice({});
const devices = [author, observer];
const sessions = [];
try {
  const member = (device, administrator = false) => ({
    publicKey: device.identity.publicKey, reader: true, writer: true, administrator,
  });
  const { definition, packages, topics } = createCollaborationDefinition({ administrators: [author.identity.publicKey] });
  const created = await createLogGenesis({
    creator: member(author, true), members: [member(observer)], privateLog: true, packages, topics,
  });
  for (const device of devices) {
    sessions.push(await createApplicationSession({
      device, definition, genesis: created.genesisBytes, casNodes: created.casNodes,
      epochKeys: new Map([[0, created.epoch0Key]]),
    }));
  }

  const [source, reader] = sessions;
  const operation = await createCollaborationClient({ session: source }).message({
    threadId: 'review', messageId: 'question', text: 'Please review the signed evidence.',
  }, { operationId: 'original-collaboration-message', authorTimestampMs: 10n });
  assert.equal((await operation.materialized()).outcome, 'accepted');
  await reader.mergeFacts(await source.exportFacts());
  const { value: { messages } } = await reader.query('collab.thread', { threadId: 'review' });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].operation.author, author.identity.publicKey);
  assert.equal(messages[0].operation.operationId, 'original-collaboration-message');
  assert.equal(messages[0].operation.opId, (await operation.inspect()).opId);
  assert.equal(source.revision().stateRoot, reader.revision().stateRoot);
  console.log(JSON.stringify({ collaborationConverged: true, stateRoot: reader.revision().stateRoot }));
} finally {
  await Promise.allSettled(sessions.map(session => session.close()));
  await Promise.allSettled(devices.map(device => device.close()));
}
