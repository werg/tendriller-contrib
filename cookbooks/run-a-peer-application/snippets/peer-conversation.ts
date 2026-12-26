import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session';
import type { ApplicationInputSchema } from '@chronolog/peer-session';

const messageInput: ApplicationInputSchema = {
  type: 'object',
  properties: { text: { type: 'string', minLength: 1, maxLength: 4096 } },
  required: ['text'],
  additionalProperties: false,
};

const conversationReducer = `
import { defineReducer } from 'chronolog/reducer';
export default defineReducer({
  initialState: [],
  commands: {
    postMessage: {
      input: __MESSAGE_INPUT__,
      run(state, input, tx) {
        const message = { text: input.text, author: tx.author, opId: tx.opId, authorTimestampMs: tx.authorTimestampMs };
        return { state: [...state, message], events: [{ topic: 'conversation', payload: message }] };
      },
    },
  },
  queries: {
    conversation: { input: { type: 'null' }, run: state => ({ messages: state }) },
  },
});
`.replace('__MESSAGE_INPUT__', JSON.stringify(messageInput));

export const conversationImports = { 'app/conversation': conversationReducer };
export const conversationTopics = { conversation: { module: 'app/conversation', initialState: [] } };
export const conversation = defineApplication({
  id: 'peer-conversation', version: '1',
  commands: {
    postMessage: defineCommand({
      description: 'Author a message in the shared conversation.',
      input: messageInput,
      topic: 'conversation', command: 'postMessage',
    }),
  },
  queries: {
    conversation: defineQuery({
      description: 'Read messages from one coherent revision.',
      input: { type: 'null' },
      topic: 'conversation', query: 'conversation',
    }),
  },
});
