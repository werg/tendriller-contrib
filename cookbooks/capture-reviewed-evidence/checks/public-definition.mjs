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
      prepare(input) { return [{ topic: 'evidence', input }]; },
    }),
  }, queries: {
    evidence: defineQuery({ description: 'Read retained evidence.', input: { type: 'null' },
      read(view) { return view.readEvents({ topics: ['retained-evidence'], limit: 128 }).events.map(event => event.payload); },
    }),
  } });
}

export const evidenceImports = { 'app/evidence': `
export default {
  reduce(state, tx) {
    return { ok: true, state: [...(state ?? []), tx.payload], events: [{ topic: 'retained-evidence', payload: tx.payload }] };
  },
};
` };
export const evidenceTopics = { evidence: { module: 'app/evidence', initialState: [] } };
