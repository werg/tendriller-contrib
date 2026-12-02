import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session/browser';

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
    db.exec('INSERT OR REPLACE INTO habits (id, name, archived, created_at) VALUES (?, ?, 0, ?)', [id, name, now]);
    return { ok: true, id };
  }
  if (action === 'toggle') {
    const habitId = String(input?.habitId ?? '').trim();
    const day = String(input?.day ?? '').trim();
    if (!habitId || !/^\\d{4}-\\d{2}-\\d{2}$/.test(day)) throw new Error('valid habitId and YYYY-MM-DD day required');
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
export default {
  reduce(state, tx, ctx) {
    if (!ctx.can('writer')) return { ok: false, code: 'writer_required' };
    try {
      return withDb(state?.dbRoot, db => {
        if (!state?.dbRoot) ensureSchema(db);
        apply(db, tx.payload, tx);
        return { ok: true, state: { dbRoot: db.commit() } };
      });
    } catch (error) {
      return { ok: false, code: 'invalid_write', detail: String(error.message) };
    }
  },
  query(state, args) {
    if (!state?.dbRoot) return { habits: [], checkins: [] };
    return withDb(state.dbRoot, db => read(db, args));
  },
};
`;

export const imports = { 'app/habits': REDUCER };
export const topics = { habits: { module: 'app/habits' } };
export const definition = defineApplication({
  id: 'habit-tracker',
  version: '1',
  commands: {
    addHabit: defineCommand({
      description: 'Add habit in the habit-tracker page.',
      input: { type: 'object', properties: { id: { type: 'string', maxLength: 64 }, name: { type: 'string', maxLength: 120 } }, required: ['id', 'name'], additionalProperties: false },
      prepare: input => [{ topic: 'habits', input: { ...input, action: 'add_habit' } }],
    }),
    toggle: defineCommand({
      description: 'Toggle in the habit-tracker page.',
      input: { type: 'object', properties: { habitId: { type: 'string', maxLength: 64 }, day: { type: 'string', maxLength: 10 }, done: { type: 'boolean' } }, required: ['habitId', 'day'], additionalProperties: false },
      prepare: input => [{ topic: 'habits', input: { ...input, action: 'toggle' } }],
    }),
    archive: defineCommand({
      description: 'Archive in the habit-tracker page.',
      input: { type: 'object', properties: { id: { type: 'string', maxLength: 64 } }, required: ['id'], additionalProperties: false },
      prepare: input => [{ topic: 'habits', input: { ...input, action: 'archive' } }],
    }),
  },
  queries: {
    board: defineQuery({
      description: 'Read the habit-tracker page.',
      input: { anyOf: [{ type: 'null' }, { type: 'object', properties: {  }, additionalProperties: false }] },
      read: (view, input) => view.query('habits', input),
    }),
  },
});
