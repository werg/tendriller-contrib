import { pinApplicationInterface } from '@tendriller/kit/helpers/pinned-interface';
import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session/browser';
import type { ApplicationInputSchema } from '@chronolog/peer-session/browser';

export interface Habit {
  id: string;
  name: string;
  created_at?: number;
}

export interface Checkin {
  habit_id: string;
  day: string;
  done?: number;
}

export interface HabitBoardResult {
  habits: Habit[];
  checkins: Checkin[];
}

const commandInputs = {
  add_habit: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 64 }, name: { type: 'string', maxLength: 120 } }, required: ['id', 'name'], additionalProperties: false },
  toggle: { type: 'object', properties: { habitId: { type: 'string', minLength: 1, maxLength: 64 }, day: { type: 'string', maxLength: 10 }, done: { type: 'boolean' } }, required: ['habitId', 'day'], additionalProperties: false },
  archive: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 64 } }, required: ['id'], additionalProperties: false },
} as const satisfies Record<string, ApplicationInputSchema>;

const boardInput = {
  anyOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: false }],
} as const satisfies ApplicationInputSchema;

const REDUCER = `
import { rowsToObjects, withDb } from 'chronolog/sqlite-helpers';

function ensureSchema(db) {
  db.exec(\`
    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checkins (
      habit_id TEXT NOT NULL,
      day TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (habit_id, day)
    );
  \`);
}

function apply(db, input, tx) {
  const now = Number(tx.authorTimestampMs);
  const action = String(input?.action ?? '');
  if (action === 'add_habit') {
    const id = String(input?.id ?? '').trim();
    const name = String(input?.name ?? '').trim();
    if (!id || id.length > 64 || !name || name.length > 120) throw new Error('valid id and name required');
    db.exec('INSERT INTO habits (id, name, archived, created_at) VALUES (?, ?, 0, ?)', [id, name, now]);
    return { ok: true, id };
  }
  if (action === 'toggle') {
    const habitId = String(input?.habitId ?? '').trim();
    const day = String(input?.day ?? '').trim();
    if (!habitId || !/^\\d{4}-\\d{2}-\\d{2}$/.test(day)) throw new Error('valid habitId and YYYY-MM-DD day required');
    const [year, month, date] = day.split('-').map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    if (month < 1 || month > 12 || date < 1 || date > [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]) throw new Error('valid calendar day required');
    if (!db.query('SELECT 1 FROM habits WHERE id = ? AND archived = 0', [habitId]).rows.length) throw new Error('active habit required');
    const done = input?.done === false ? 0 : 1;
    db.exec(
      'INSERT INTO checkins (habit_id, day, done, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(habit_id, day) DO UPDATE SET done = excluded.done, updated_at = excluded.updated_at',
      [habitId, day, done, now],
    );
    return { ok: true, habitId, day, done: Boolean(done) };
  }
  if (action === 'archive') {
    const id = String(input?.id ?? '').trim();
    if (!id) throw new Error('id required');
    db.exec('UPDATE habits SET archived = 1 WHERE id = ?', [id]);
    return { ok: true, id };
  }
  throw new Error('unknown action: ' + action);
}

function read(db) {
  const habits = rowsToObjects(db.query('SELECT id, name, created_at FROM habits WHERE archived = 0 ORDER BY created_at ASC, id ASC'));
  const checkins = rowsToObjects(db.query('SELECT habit_id, day, done FROM checkins WHERE done = 1 ORDER BY day DESC LIMIT 1000'));
  return { habits, checkins };
}
const applicationProgram = {
  reduce(state, tx, ctx) {
    if (tx.guest !== undefined || !ctx.can('write')) return { ok: false, code: 'writer_required' };
    try {
      return withDb(state?.dbRoot, db => {
        if (!state?.dbRoot) ensureSchema(db);
        apply(db, { ...tx.payload.arguments, action: tx.payload.command }, tx);
        return { ok: true, state: { dbRoot: db.commit() } };
      });
    } catch (error) {
      return { ok: false, code: 'invalid_write', detail: String(error.message) };
    }
  },
  query(state, request) {
    if (request?.query !== 'board') throw new Error('unknown_query');
    const args = request.arguments;
    if (!state?.dbRoot) return { habits: [], checkins: [] };
    return withDb(state.dbRoot, db => read(db, args));
  },
};
`;

export const topics = { habits: { module: 'app/habits' } };
export const definition = defineApplication({
  id: 'habit-tracker',
  version: '2',
  commands: {
    addHabit: defineCommand({
      description: 'Add habit in the habit-tracker page.',
      input: commandInputs.add_habit,
      topic: 'habits', command: 'add_habit',
    }),
    toggle: defineCommand({
      description: 'Toggle in the habit-tracker page.',
      input: commandInputs.toggle,
      topic: 'habits', command: 'toggle',
    }),
    archive: defineCommand({
      description: 'Archive in the habit-tracker page.',
      input: commandInputs.archive,
      topic: 'habits', command: 'archive',
    }),
  },
  queries: {
    board: defineQuery<typeof boardInput, HabitBoardResult>({
      description: 'Read the habit-tracker page.',
      input: boardInput,
      topic: 'habits', query: 'board',
    }),
  },
});

export const imports = {
  'app/habits': pinApplicationInterface(REDUCER, {
    topic: 'habits', commands: definition.commands, queries: definition.queries,
  }),
};
