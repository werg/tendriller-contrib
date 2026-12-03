import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ContentAddressedStore, MemoryBytesStore, casRef, parseCasRef,
  createDeviceRegistryProofVerifier, putDeviceRegistryProjectionProof,
  putObservationCertificate, verifyPublicObservation,
  DEVICE_REGISTRY_VERIFIER_CAS_REF, DEVICE_REGISTRY_VERIFIER_SHA256,
  DEVICE_REGISTRY_METERED_VERIFIER_SHA256,
} from '@chronolog/peer-session/kernel';

const directory = process.argv[2];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const raw = new Uint8Array(await readFile(new URL(import.meta.resolve('@chronolog/peer-session/device-registry-verifier.wasm'))));
const metered = new Uint8Array(await readFile(new URL(import.meta.resolve('@chronolog/peer-session/device-registry-verifier-metered.wasm'))));
assert.equal(sha256(raw), DEVICE_REGISTRY_VERIFIER_SHA256);
assert.equal(sha256(metered), DEVICE_REGISTRY_METERED_VERIFIER_SHA256);
const dynamic = await createDeviceRegistryProofVerifier(raw);
const module = await WebAssembly.compile(metered);
const observationProofModules = { [DEVICE_REGISTRY_METERED_VERIFIER_SHA256]: module };
const originalCompile = WebAssembly.compile;
let compilationAttempted = false;
WebAssembly.compile = () => {
  compilationAttempted = true;
  throw new Error('Static proof verification attempted runtime compilation');
};
try {
  const pinned = await createDeviceRegistryProofVerifier(undefined, { precompiledModules: observationProofModules });
  const results = [];
  for (const name of ['projection', 'admission']) {
    const bytes = async file => new Uint8Array(await readFile(join(directory, 'fixtures', name, file)));
    const receipt = await bytes('receipt.bin'), journal = await bytes('journal.json'), unresolved = await bytes('unresolved-receipt.bin');
    const expected = JSON.parse(new TextDecoder().decode(await bytes('expected.json')));
    assert.deepEqual(JSON.parse(new TextDecoder().decode(journal)), expected);
    assert.equal(expected.valid, true, 'Both fixtures must prove actual device authorization');
    assert.equal(expected.publicKey.length, 1952 * 2);
    assert.equal(expected.wrapKey.length, 1216 * 2);
    assert.equal(receipt[0], 1, 'Only the final succinct STARK receipt is accepted');
    const proof = { receipt, journal };
    assert.deepEqual(dynamic.verify(proof, expected), expected);
    assert.deepEqual(pinned.verify(proof, expected), expected);
    assert.throws(() => pinned.verify({ receipt: unresolved, journal }, expected), /DEVICE_PROOF_INVALID/u);
    const altered = receipt.slice(); altered[32] ^= 1;
    assert.throws(() => pinned.verify({ receipt: altered, journal }, expected), /DEVICE_PROOF_INVALID/u);
    const target = expected.target.slice(0, -1) + (expected.target.endsWith('0') ? '1' : '0');
    assert.throws(() => pinned.verify(proof, { ...expected, target }), /DEVICE_PROOF_QUERY_MISMATCH/u);

    const cas = new ContentAddressedStore({ store: new MemoryBytesStore() });
    assert.equal(casRef(await cas.put(raw, [], 'public')), DEVICE_REGISTRY_VERIFIER_CAS_REF);
    const refs = await putDeviceRegistryProjectionProof(cas, proof);
    const certificate = {
      format: 'chronolog-observation/v1', source: expected.source,
      projection: { kind: 'device-authorized', target: expected.target, publicKey: expected.publicKey, wrapKey: expected.wrapKey },
      coverage: expected.coverage, result: { present: true, value: expected.valid },
      proof: { profile: 'risc0-device-registry/v2', ...refs, verifierRef: DEVICE_REGISTRY_VERIFIER_CAS_REF },
    };
    const ref = await putObservationCertificate(cas, certificate);
    const options = { ref, cas, fuelBudget: 2_000_000, maxMemoryBytes: 16 * 1024 * 1024, sandboxOptions: { observationProofModules } };
    const verified = await verifyPublicObservation(options);
    assert.equal(verified.status, 'observation-verified');
    assert.deepEqual(verified.certificate, certificate);
    assert.deepEqual(verified.disclosure, { target: expected.target, exportName: 'device-registry', permitted: true, disclosure: 'predicate' });
    const cold = new ContentAddressedStore({ store: new MemoryBytesStore() });
    await cold.putManyVerified(await cas.collectSubgraph([parseCasRef(ref)], { allowedPartition: 'public' }));
    assert.deepEqual(await verifyPublicObservation({ ...options, cas: cold }), verified);
    const changed = await putObservationCertificate(cas, { ...certificate, result: { present: true, value: !expected.valid } });
    await assert.rejects(verifyPublicObservation({ ...options, ref: changed }), /OBSERVATION_STATEMENT_MISMATCH/u);
    results.push({ fixture: name, receiptBytes: receipt.length, receiptSha256: sha256(receipt), journalSha256: sha256(journal),
      publicObservation: true, coldPublicCas: true, dynamicAndStaticAgree: true, rejectsUnresolvedReceipt: true,
      rejectsTampering: true, rejectsWrongTarget: true, rejectsChangedPredicate: true });
  }
  assert.equal(compilationAttempted, false);
  console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch,
    profile: 'risc0-device-registry/v2', verifierSha256: sha256(raw), meteredVerifierSha256: sha256(metered),
    staticCompilationAttempted: compilationAttempted, fixtures: results }));
} finally {
  WebAssembly.compile = originalCompile;
}
