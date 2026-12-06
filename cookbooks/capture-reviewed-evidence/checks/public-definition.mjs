// A small declared application for the public-package qualification only.
export function sensingDefinition({ defineApplication, defineCommand, defineQuery }) {
  return defineApplication({ id: 'cookbook-sensing-check', version: '1', commands: {
    retainEvidence: defineCommand({ description: 'Keep the reviewed response.',
      input: { type: 'object', properties: {
        requestId: { type: 'string' }, recipient: { type: 'string' }, operationId: { type: 'string' }, text: { type: 'string' },
        reference: { anyOf: [{ type: 'null' }, { type: 'object', properties: {
          profile: { type: 'string', enum: ['authored-content-v1'] }, applicationId: { type: 'string' }, id: { type: 'string' },
          epoch: { type: 'integer' }, bytes: { type: 'integer' }, mediaType: { type: 'string' },
        }, required: ['profile', 'applicationId', 'id', 'epoch', 'bytes', 'mediaType'], additionalProperties: false }] }, observedAt: { anyOf: [{ type: 'null' }, { type: 'number' }] },
      }, required: ['requestId', 'recipient', 'operationId', 'text', 'reference', 'observedAt'], additionalProperties: false },
      topic: 'evidence', command: 'retainEvidence',
    }),
  }, queries: {
    evidence: defineQuery({ description: 'Read retained evidence.', input: { type: 'null' },
      topic: 'evidence', query: 'evidence',
    }),
  } });
}

export const evidenceImports = { 'app/evidence': `
export default {
  reduce(state, tx) {
    if (tx.payload?.command !== 'retainEvidence') return { ok: false, code: 'unknown_command' };
    const value = tx.payload.arguments;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, code: 'invalid_arguments' };
    return { ok: true, state: [...(state ?? []), value], events: [{ topic: 'retained-evidence', payload: value }] };
  },
  query(state, request) {
    if (request?.query !== 'evidence') throw new Error('unknown_query');
    return (state ?? []).slice(-128);
  },
};
` };
export const evidenceTopics = { evidence: { module: 'app/evidence', initialState: [] } };
