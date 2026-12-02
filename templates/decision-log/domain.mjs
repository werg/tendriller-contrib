const REDUCER = `
import { openDb } from 'chronolog:sqlite';

const VALID_STATUS = new Set(['proposed', 'accepted', 'superseded', 'rejected']);

function ensureSchema(db) {
  db.exec(\`
    CREATE TABLE IF NOT EXISTS decisions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'proposed',
      context TEXT NOT NULL DEFAULT '',
      decision TEXT NOT NULL DEFAULT '',
      alternatives TEXT NOT NULL DEFAULT '',
      owner TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );
  \`);
}

export function apply(ctx, input) {
  if (!ctx.can('writer')) throw new Error('writer permission required');
  const db = openDb(ctx);
  ensureSchema(db);
  const now = Number(ctx.timestamp ?? 0);
  const action = String(input?.action ?? '');
  if (action === 'upsert') {
    const id = String(input?.id ?? '').trim();
    const title = String(input?.title ?? '').trim();
    if (!id || id.length > 64) throw new Error('valid id required');
    if (!title || title.length > 200) throw new Error('title required');
    const status = VALID_STATUS.has(input?.status) ? input.status : 'proposed';
    db.run(
      \`INSERT INTO decisions (id, title, status, context, decision, alternatives, owner, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         status = excluded.status,
         context = excluded.context,
         decision = excluded.decision,
         alternatives = excluded.alternatives,
         owner = excluded.owner,
         updated_at = excluded.updated_at\`,
      [
        id,
        title,
        status,
        String(input?.context ?? '').slice(0, 8000),
        String(input?.decision ?? '').slice(0, 8000),
        String(input?.alternatives ?? '').slice(0, 8000),
        String(input?.owner ?? ctx.author ?? '').slice(0, 120),
        now,
      ],
    );
    return { ok: true, id, status };
  }
  if (action === 'set_status') {
    const id = String(input?.id ?? '').trim();
    const status = String(input?.status ?? '');
    if (!id || !VALID_STATUS.has(status)) throw new Error('valid id and status required');
    db.run('UPDATE decisions SET status = ?, updated_at = ? WHERE id = ?', [status, now, id]);
    return { ok: true, id, status };
  }
  if (action === 'delete') {
    const id = String(input?.id ?? '').trim();
    if (!id) throw new Error('id required');
    db.run('DELETE FROM decisions WHERE id = ?', [id]);
    return { ok: true, id };
  }
  throw new Error('unknown action: ' + action);
}

export function query(ctx, args) {
  const db = openDb(ctx);
  ensureSchema(db);
  const q = String(args?.q ?? '').trim().toLowerCase();
  const status = String(args?.status ?? '').trim();
  let sql = 'SELECT id, title, status, context, decision, alternatives, owner, updated_at FROM decisions WHERE 1=1';
  const params = [];
  if (status && VALID_STATUS.has(status)) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (q) {
    sql += ' AND (lower(title) LIKE ? OR lower(context) LIKE ? OR lower(decision) LIKE ?)';
    const like = '%' + q + '%';
    params.push(like, like, like);
  }
  sql += ' ORDER BY updated_at DESC, id ASC LIMIT 200';
  return { decisions: db.all(sql, params) };
}
`;

export const imports = { 'app/decisions': REDUCER };
export const topics = {
  decisions: { module: 'app/decisions' },
};
export const definition = {
  topics,
  commands: {
    upsert: { topic: 'decisions', input: payload => ({ action: 'upsert', ...payload }) },
    setStatus: { topic: 'decisions', input: payload => ({ action: 'set_status', ...payload }) },
    remove: { topic: 'decisions', input: payload => ({ action: 'delete', ...payload }) },
  },
  queries: {
    list: { topic: 'decisions' },
  },
};
