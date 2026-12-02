const REDUCER = `
import { openDb } from 'chronolog:sqlite';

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

export function apply(ctx, input) {
  if (!ctx.can('writer')) throw new Error('writer permission required');
  const db = openDb(ctx);
  ensureSchema(db);
  const now = Number(ctx.timestamp ?? 0);
  const action = String(input?.action ?? '');
  if (action === 'add_habit') {
    const id = String(input?.id ?? '').trim();
    const name = String(input?.name ?? '').trim();
    if (!id || id.length > 64 || !name || name.length > 120) throw new Error('valid id and name required');
    db.run('INSERT OR REPLACE INTO habits (id, name, archived, created_at) VALUES (?, ?, 0, ?)', [id, name, now]);
    return { ok: true, id };
  }
  if (action === 'toggle') {
    const habitId = String(input?.habitId ?? '').trim();
    const day = String(input?.day ?? '').trim();
    if (!habitId || !/^\\d{4}-\\d{2}-\\d{2}$/.test(day)) throw new Error('valid habitId and YYYY-MM-DD day required');
    const done = input?.done === false ? 0 : 1;
    db.run(
      'INSERT INTO checkins (habit_id, day, done, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(habit_id, day) DO UPDATE SET done = excluded.done, updated_at = excluded.updated_at',
      [habitId, day, done, now],
    );
    return { ok: true, habitId, day, done: Boolean(done) };
  }
  if (action === 'archive') {
    const id = String(input?.id ?? '').trim();
    if (!id) throw new Error('id required');
    db.run('UPDATE habits SET archived = 1 WHERE id = ?', [id]);
    return { ok: true, id };
  }
  throw new Error('unknown action: ' + action);
}

export function query(ctx) {
  const db = openDb(ctx);
  ensureSchema(db);
  const habits = db.all('SELECT id, name, created_at FROM habits WHERE archived = 0 ORDER BY created_at ASC, id ASC');
  const checkins = db.all('SELECT habit_id, day, done FROM checkins WHERE done = 1 ORDER BY day DESC LIMIT 1000');
  return { habits, checkins };
}
`;

export const imports = { 'app/habits': REDUCER };
export const topics = {
  habits: { module: 'app/habits' },
};
export const definition = {
  topics,
  commands: {
    addHabit: { topic: 'habits', input: payload => ({ action: 'add_habit', ...payload }) },
    toggle: { topic: 'habits', input: payload => ({ action: 'toggle', ...payload }) },
    archive: { topic: 'habits', input: payload => ({ action: 'archive', ...payload }) },
  },
  queries: {
    board: { topic: 'habits' },
  },
};
