import test from 'node:test';
import assert from 'node:assert/strict';
import { publicSourceViolations } from '../distribution/public-boundaries.mjs';

const markdown = { markdown: true };

test('retired hosted signal calls fail in source and active Markdown examples', () => {
  for (const call of ['connectHostedSignals(options)', 'host.connectSignals(options)', 'tendril.control.start()']) {
    assert.deepEqual(publicSourceViolations(call), ['retains a retired API']);
    for (const fence of ['```js', '~~~typescript']) {
      const closing = fence.startsWith('```') ? '```' : '~~~';
      assert.deepEqual(publicSourceViolations(`${fence}\n${call}\n${closing}`, markdown), ['retains a retired API']);
    }
  }
});

test('every executable fence is checked; only non-executable fences are exempt', () => {
  assert.deepEqual(publicSourceViolations('```text\nhost.connectSignals(options)\n```', markdown), []);
  assert.deepEqual(publicSourceViolations('```js historical\nhost.connectSignals(options)\n```', markdown), ['retains a retired API']);
});

test('current installed-session examples pass and private source imports remain rejected', () => {
  const current = '```js\ntendril.signals.install(session.signals);\nfor await (const event of session.signals.subscribe({ mode: "latest" })) {}\n```';
  assert.deepEqual(publicSourceViolations(current, markdown), []);
  const privateImport = "import { secret } from '../../../tendriller/runtime/src/internal.mjs';";
  assert.deepEqual(publicSourceViolations(privateImport), ['imports private sibling source']);
  assert.deepEqual(publicSourceViolations(`~~~js\n${privateImport}\n~~~`, markdown), ['imports private sibling source']);
});

test('removed Chronolog finality, vault and provisioning APIs fail in active examples only', () => {
  for (const call of ['session.finality.closeAuthorTime(t)', 'session.vaults.seal(id, v)', "import { vaultBoxPolicy } from 'chronolog/vaults'", "policy: { kind: 'fixed-validator' }", "ctx.query('$permissions', { check })", 'session.provisioning.createProvisioningRequest()']) {
    assert.deepEqual(publicSourceViolations(call), ['retains a removed Chronolog API'], call);
    assert.deepEqual(publicSourceViolations('```js\n' + call + '\n```', markdown), ['retains a removed Chronolog API'], call);
    assert.deepEqual(publicSourceViolations('```text\n' + call + '\n```', markdown), [], call);
  }
  const current = "session.groups.seal(id, v, { registry: 'groups' }); groupBoxPolicy('body', 'group_id', 'groups'); session.finality(domain); ctx.can('scope', actor, { scope: 'x' });";
  assert.deepEqual(publicSourceViolations(current), []);
});


test('the removed v2 application stack fails in active examples only', () => {
  for (const call of [
    'createApplicationSession({ device, definition })', 'await createApplicationOwner(port)', 'connectApplicationOwner(port)',
    'defineApplicationSpace({})', 'createLogGenesis({ bundle })', 'createPageGenesis({ paranoid: true })',
    'session.connectPeer(peer)', 'session.admission.opStatus(opId)', "{ $admission: { schedule: 'open' } }; $admission.schedule",
    'session.settledReadView()', 'activateConsensus(spec)', 'session.createWitness(q)', 'verifyExecutionWitness(w)',
    'NotaryReceipt', 'watermarkOf(receipt)', 'schedulePolicy()', "import { virtualFs } from 'chronolog/fs'",
    "await session.seal({ reducers: ['ledger'] })", "import { monotonicSeals } from 'chronolog/seals'",
  ]) {
    assert.deepEqual(publicSourceViolations(call), ['retains the removed v2 application stack'], call);
    assert.deepEqual(publicSourceViolations('```js\n' + call + '\n```', markdown), ['retains the removed v2 application stack'], call);
    assert.deepEqual(publicSourceViolations('```text\n' + call + '\n```', markdown), [], call);
  }
  assert.deepEqual(publicSourceViolations("import { LogApplicationSession } from '@chronolog/peer-session/log-service'; await app.whenFinal(domain); session.finality(domain);"), []);
});


test('templates, consumers and fenced examples share the complete public contract', () => {
  const retired = [
    'createGenerationRegistry({})', 'signTransitionRequest({})',
    'session.reapply(id)', 'operation.applied()', 'operation.shared()',
    'session.reauthorRejected()', 'afterOps: [id]', 'requiresRejected: [id]', "onAssumptionFailed: 'record_conflict'",
    'session.recoveryPoint()', 'openNativeApplication({})',
    'prepareSqlApplication({})', 'schemaDigest: fixed', 'schemaAdministrator: signer',
    "policy: { kind: 'fixed-validator' }", 'a.finality.voteAuthorTime(t)',
    'await session.finality.submitProofs(p)', 'FINALITY_QUORUM_REQUIRED',
    'session.finalityStatus(id)', 'session.equivocationProofs()',
    'finalityPolicy: policy', '$finality', 'finalizer: true',
    'session.vaults.seal(id, value)', 'vaultBoxPolicy("payload")', '$keys.topicRings',
  ];
  for (const source of retired) {
    const violations = publicSourceViolations(source);
    assert.ok(violations.length, source);
    assert.deepEqual(publicSourceViolations('```ts\n' + source + '\n```', markdown), violations, source);
    assert.deepEqual(publicSourceViolations('```text\n' + source + '\n```', markdown), [], source);
  }
});

test('pinned topic routes and independent progress facts are valid', () => {
  const source = `
    defineCommand({ topic: 'inventory', command: 'transfer', input: schema });
    defineQuery({ topic: 'inventory', query: 'balances', input: schema });
    bindApplicationSession(session, definition);
    session.command('transfer', input, { operationId, assumptions: { checks: [{ kind: 'op_accepted', opId }], onFailed: 'record_conflict' } });
    operation.materialized(); operation.retained(); operation.finalized();
    session.finality(domain); session.groups.create({ members });
    const display = observation.finality;
    const pending = { kind: 'none' };
  `;
  assert.deepEqual(publicSourceViolations(source), []);
});

test('long fences and unterminated examples cannot hide executable calls', () => {
  const source = '````javascript\nconst text = `\n```\n`;\nconnectHostedSignals(options)\n````';
  assert.deepEqual(publicSourceViolations(source, markdown), ['retains a retired API']);
  assert.deepEqual(publicSourceViolations('~~~ts\nconnectHostedSignals(options)', markdown), ['retains a retired API']);
  assert.deepEqual(publicSourceViolations('Discuss connectHostedSignals(options) in historical prose.', markdown), []);
});
