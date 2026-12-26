import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session';
import type { ApplicationInputSchema } from '@chronolog/peer-session';
import { conversation } from './peer-conversation.ts';

const input = (properties: Record<string, ApplicationInputSchema>): ApplicationInputSchema => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const id: ApplicationInputSchema = { type: 'string', minLength: 1, maxLength: 128 };
const taskInput = input({ taskId: id });
const contracts: Record<string, { description: string; input: ApplicationInputSchema }> = {
  initializeTaskBoard: {
    description: 'Create the shared task table and its write policy.',
    input: { type: 'null' },
  },
  addTask: {
    description: 'Create an open task.',
    input: input({ taskId: id, title: { type: 'string', minLength: 1, maxLength: 512 } }),
  },
  claimTask: {
    description: 'Claim an open task at its signed position in history.',
    input: taskInput,
  },
  finishTask: {
    description: 'Complete a task still claimed by this signer.',
    input: taskInput,
  },
};

const taskProgram = `import { sqlDatabaseComponent as sql } from 'chronolog/sql';
import { defineReducer } from 'chronolog/reducer';
const contracts = __CONTRACTS__;
const commands = {
initializeTaskBoard: () => ({
          action: 'migrate', mode: 'admin',
          statements: ['CREATE TABLE tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL, claimant TEXT, status TEXT NOT NULL DEFAULT \\'open\\')'],
          policies: {
            tasks: {
              insert: "NEW.claimant IS NULL AND NEW.status = 'open'",
              update: "NEW.id = OLD.id AND NEW.title = OLD.title AND NEW.claimant = actor() AND OLD.status = 'open' AND ((OLD.claimant IS NULL AND NEW.status = 'open') OR (OLD.claimant = actor() AND NEW.status = 'done'))",
              delete: '0',
            },
          },
        }),

addTask: ({ taskId, title }) => ({ statements: [{ sql: 'INSERT INTO tasks(id,title) VALUES(?,?)', params: [taskId, title] }] }),

claimTask: ({ taskId }) => ({
          preconditions: [{ sql: "SELECT claimant IS NULL AND status='open' FROM tasks WHERE id=?", params: [taskId], expect: { firstValue: 1 }, code: 'task_unavailable' }],
          statements: [{ sql: 'UPDATE tasks SET claimant=actor() WHERE id=?', params: [taskId] }],
          events: [{ topic: 'tasks', payload: { type: 'task.claimed', taskId } }],
        }),

finishTask: ({ taskId }) => ({
          preconditions: [{ sql: "SELECT claimant=actor() AND status='open' FROM tasks WHERE id=?", params: [taskId], expect: { firstValue: 1 }, code: 'claim_required' }],
          statements: [{ sql: "UPDATE tasks SET status='done' WHERE id=?", params: [taskId] }],
        })
};
export default defineReducer({
  initialState: null,
  commands: Object.fromEntries(Object.entries(commands).map(([name, build]) => [name, {
    ...contracts[name],
    run: (state, input, tx, ctx) => sql.reduce(state, { ...tx, payload: build(input) }, ctx),
  }])),
  queries: {
    board: {
      input: { type: 'null' },
      run(state, input, ctx) {
        const { rows } = sql.query(state, { sql: 'SELECT id,title,claimant,status FROM tasks ORDER BY id LIMIT 200' }, ctx);
        return rows.map(([id, title, claimant, status]) => ({ id, title, claimant, status }));
      },
    },
  },
});
`.replace('__CONTRACTS__', JSON.stringify(contracts));

export const taskImports = { 'app/tasks': taskProgram };
export const taskTopics = { tasks: { module: 'app/tasks' } };
export const taskBoard = defineApplication({
  id: 'shared-peer-task-board', version: '2',
  commands: {
    ...conversation.commands,
    ...Object.fromEntries(Object.entries(contracts).map(([command, contract]) => [command,
      defineCommand({ ...contract, topic: 'tasks', command }),
    ])),
  },
  queries: {
    ...conversation.queries,
    board: defineQuery({ description: 'Read the task board at one exact revision.', input: { type: 'null' }, topic: 'tasks', query: 'board' }),
  },
});
