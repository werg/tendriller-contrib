import { defineApplication } from '@chronolog/peer-session/browser';
import { agentPipe } from '@tendriller/kit/helpers/agent-pipe';
import { callCommands, callQueries, callImports, callBindings, CALL_REDUCER_SOURCE } from '@tendriller/kit/helpers/call-domain';
import { browserImports, browserTopics } from './vendor/shared-browser-domain.mjs';

const pipe = agentPipe();
export const reducerSource = CALL_REDUCER_SOURCE;
export const imports = Object.freeze({ ...callImports, ...pipe.imports, ...browserImports });
export const topics = Object.freeze({ ...callBindings, ...pipe.topics, ...browserTopics });

export const definition = defineApplication({
  id: 'tendriller.call-room', version: '3',
  commands: { ...callCommands, ...pipe.commands },
  queries: { ...callQueries, ...pipe.queries },
});
