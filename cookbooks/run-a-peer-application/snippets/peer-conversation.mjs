import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session';

const conversationReducer = `
export default {
  reduce(state, tx) {
    const message = { ...tx.payload, author: tx.author, opId: tx.opId, authorTimestampMs: tx.authorTimestampMs };
    return { ok: true, state: [...(state ?? []), message], events: [{ topic: 'conversation', payload: message }] };
  },
  query(state) { return state ?? []; }
};
`;

export const conversationImports = { 'app/conversation': conversationReducer };
export const conversationTopics = { conversation: { module: 'app/conversation', initialState: [] } };

export const conversation = defineApplication({
  id: 'peer-conversation', version: '1',
  commands: {
    postMessage: defineCommand({
      description: 'Author a message in the shared conversation.',
      input: {
        type: 'object',
        properties: {
          text: { type: 'string', minLength: 1, maxLength: 4096 },
        },
        required: ['text'], additionalProperties: false,
      },
      prepare: ({ text }) => [{ topic: 'conversation', input: { text } }],
    }),
  },
  queries: {
    conversation: defineQuery({
      description: 'Read messages from one coherent revision.',
      input: { type: 'null' },
      read: async view => ({ messages: await view.query('conversation', null) }),
    }),
  },
});
