import test from 'node:test';
import assert from 'node:assert/strict';
import { collectorGates } from '../distribution/qualification-status.mjs';

/** @param {ReturnType<typeof collectorGates>} gates @param {number} id */
function gateOf(gates, id) {
  const gate = gates.find(item => item.id === id);
  assert(gate, `gate ${id} is missing`);
  return gate;
}

test('missing artifacts and source inspection grant no gate pass', () => {
  const gates = collectorGates(); assert.equal(gates.length, 14);
  assert(gates.every(gate => gate.status === 'not_executed'));
});

test('synthetic measurements qualify only the observed fixtures', () => {
  const gates = collectorGates({ sourceHandoffMs: 12, probeCapabilitiesMs: 3, checkpointRecoveryPass: true });
  assert.deepEqual(gates.filter(gate => gate.status !== 'not_executed').map(gate => gate.id), [6, 11]);
  assert(gates.filter(gate => [6, 11].includes(gate.id)).every(gate => gate.status === 'measured_local_fixture'));
});

test('failed fixture, malformed timing and explicit process observations remain distinct', () => {
  const gates = collectorGates({ sourceHandoffMs: NaN, probeCapabilitiesMs: Infinity, checkpointRecoveryPass: false,
    chronologFastLane: { passedFiles: null } });
  assert.equal(gateOf(gates, 6).status, 'not_executed');
  assert.equal(gateOf(gates, 11).status, 'failed_local_fixture');
  assert.equal(gateOf(gates, 13).status, 'observed_test_process_exit_0');
  assert.match(gateOf(gates, 13).evidence, /count: unknown/);
  assert.equal(gateOf(gates, 14).status, 'not_executed');
});


test('installed runtime version strings do not prove archive, WASM or platform execution', () => {
  const gates = collectorGates({ bunVersion: '1.4.5', denoVersion: 'deno 2.9.8' });
  assert.equal(gateOf(gates, 10).status, 'not_executed');
  assert.equal(gateOf(gates, 2).status, 'not_executed');
  assert(gates.every(gate => gate.status === 'not_executed'));
});

test('release archive integrity is reported as exactly that and nothing broader', () => {
  const gates = collectorGates({ releaseComposition: { compositionId: 'a'.repeat(64) } });
  const gate = gateOf(gates, 9);
  assert.equal(gate.status, 'archive_integrity_verified');
  assert.match(gate.evidence, /NOT executed/);
  assert(gates.filter(item => item.id !== 9).every(item => item.status === 'not_executed'));
  assert.equal(gateOf(collectorGates({ releaseComposition: { compositionId: 'short' } }), 9).status, 'not_executed');
});
