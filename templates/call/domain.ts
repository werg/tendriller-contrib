import { defineApplication } from '@chronolog/peer-session/browser';
import type { ApplicationQuery } from '@chronolog/peer-session/browser';
import { agentPipe } from '@tendriller/kit/helpers/agent-pipe';
import { callCommands, callQueries, callImports, callBindings, CALL_REDUCER_SOURCE } from '@tendriller/kit/helpers/call-domain';
import type { CallNote } from '@tendriller/kit/ui/call-room';
import type { CallUtterance } from '@tendriller/kit/media/call-room';
import { browserImports, browserTopics } from '@chronolog/browser/domain';

export interface CallState {
  notes?: CallNote[];
  utterances?: CallUtterance[];
}

export type CallTranscriptResult = CallUtterance[];

type TypedQuery<Q, Result> = Q extends ApplicationQuery<infer Input, unknown, infer View>
  ? ApplicationQuery<Input, Result, View>
  : never;

const pipe = agentPipe();
export const reducerSource = CALL_REDUCER_SOURCE;
export const imports = Object.freeze({ ...callImports, ...pipe.imports, ...browserImports });
export const topics = Object.freeze({ ...callBindings, ...pipe.topics, ...browserTopics });

export const definition = defineApplication({
  id: 'tendriller.call-room', version: '4',
  commands: { ...callCommands, ...pipe.commands },
  queries: {
    ...pipe.queries,
    callState: callQueries.callState as TypedQuery<typeof callQueries.callState, CallState>,
    callTranscript: callQueries.callTranscript as TypedQuery<typeof callQueries.callTranscript, CallTranscriptResult>,
  },
});
