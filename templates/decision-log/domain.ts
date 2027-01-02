import { pinApplicationInterface } from '@tendriller/kit/helpers/pinned-interface';
import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session/browser';
import type { ApplicationInputSchema } from '@chronolog/peer-session/browser';

export type DecisionStatus = 'proposed' | 'accepted' | 'superseded' | 'rejected';

export interface Decision {
  id: string;
  title: string;
  status: DecisionStatus;
  context?: string;
  decision?: string;
  alternatives?: string;
  owner?: string;
  updated_at?: number;
}

export interface DecisionListResult {
  decisions: Decision[];
}

const commandInputs = {
  upsert: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 64 }, title: { type: 'string', maxLength: 200 }, status: { type: 'string', enum: ['proposed', 'accepted', 'superseded', 'rejected'] }, context: { type: 'string', maxLength: 8000 }, decision: { type: 'string', maxLength: 8000 }, alternatives: { type: 'string', maxLength: 8000 }, owner: { type: 'string', maxLength: 120 } }, required: ['id', 'title'], additionalProperties: false },
  set_status: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 64 }, status: { type: 'string', enum: ['proposed', 'accepted', 'superseded', 'rejected'] } }, required: ['id', 'status'], additionalProperties: false },
  delete: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 64 } }, required: ['id'], additionalProperties: false },
} as const satisfies Record<string, ApplicationInputSchema>;

const listInput = {
  anyOf: [
    { type: 'null' },
    { type: 'object', properties: { q: { type: 'string', maxLength: 200 }, status: { type: 'string', maxLength: 24 } }, additionalProperties: false },
  ],
} as const satisfies ApplicationInputSchema;

const REDUCER = `
import { rowsToObjects, withDb } from 'chronolog/sqlite-helpers';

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

function apply(db, input, tx) {
  const now = Number(tx.authorTimestampMs);
  const action = String(input?.action ?? '');
  if (action === 'upsert') {
    const id = String(input?.id ?? '').trim();
    const title = String(input?.title ?? '').trim();
    if (!id || id.length > 64) throw new Error('valid id required');
    if (!title || title.length > 200) throw new Error('title required');
    const status = VALID_STATUS.has(input?.status) ? input.status : 'proposed';
    db.exec(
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
        // A display label may be bounded; the fallback signer must stay exact.
        input?.owner == null ? tx.author : String(input.owner).slice(0, 120),
        now,
      ],
    );
    return { ok: true, id, status };
  }
  if (action === 'set_status') {
    const id = String(input?.id ?? '').trim();
    const status = String(input?.status ?? '');
    if (!id || !VALID_STATUS.has(status)) throw new Error('valid id and status required');
    db.exec('UPDATE decisions SET status = ?, updated_at = ? WHERE id = ?', [status, now, id]);
    return { ok: true, id, status };
  }
  if (action === 'delete') {
    const id = String(input?.id ?? '').trim();
    if (!id) throw new Error('id required');
    db.exec('DELETE FROM decisions WHERE id = ?', [id]);
    return { ok: true, id };
  }
  throw new Error('unknown action: ' + action);
}

function read(db, args) {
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
  return { decisions: rowsToObjects(db.query(sql, params)) };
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
    if (request?.query !== 'list') throw new Error('unknown_query');
    const args = request.arguments;
    if (!state?.dbRoot) return { decisions: [] };
    return withDb(state.dbRoot, db => read(db, args));
  },
};
`;

export const topics = { decisions: { module: 'app/decisions' } };
export const definition = defineApplication({
  id: 'decision-log',
  version: '2',
  commands: {
    upsert: defineCommand({
      description: 'Upsert in the decision-log page.',
      input: commandInputs.upsert,
      topic: 'decisions', command: 'upsert',
    }),
    setStatus: defineCommand({
      description: 'Set status in the decision-log page.',
      input: commandInputs.set_status,
      topic: 'decisions', command: 'set_status',
    }),
    remove: defineCommand({
      description: 'Remove in the decision-log page.',
      input: commandInputs.delete,
      topic: 'decisions', command: 'delete',
    }),
  },
  queries: {
    list: defineQuery<typeof listInput, DecisionListResult>({
      description: 'Read the decision-log page.',
      input: listInput,
      topic: 'decisions', query: 'list',
    }),
  },
});

export const imports = {
  'app/decisions': pinApplicationInterface(REDUCER, {
    topic: 'decisions', commands: definition.commands, queries: definition.queries,
  }),
};
