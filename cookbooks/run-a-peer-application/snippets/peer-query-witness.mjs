import { verifyExecutionWitness } from '@chronolog/peer-session/proofs';

/** Export from the actual owner. This may disclose private originals and resources. */
export async function captureReviewedQueries(session, queries) {
  const result = await session.createWitness({ queries });
  if (result.kind !== 'created') throw new Error(`WITNESS_CAPTURE_${result.kind.toUpperCase()}: ${JSON.stringify(result)}`);
  return result;
}

/** Caller selects the source revision and exact questions; this does not assert settlement. */
export async function verifyReviewedQueries(kernel, expected, witness) {
  const result = await verifyExecutionWitness({ kernel, expected, witness });
  if (result.kind !== 'verified') throw new Error(`WITNESS_VERIFICATION_${result.kind.toUpperCase()}: ${JSON.stringify(result)}`);
  try { return { revision: result.accepted.id, queries: result.statement.queries }; }
  finally { result.candidate.dispose(); }
}
