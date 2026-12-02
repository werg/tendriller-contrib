import { connectConfiguredPage } from '@tendriller/kit/connection';
import { definition } from './domain.mjs';

const statusEl = document.getElementById('status');
const listEl = document.getElementById('list');
const form = document.getElementById('composer');
const searchEl = document.getElementById('search');
const filterStatusEl = document.getElementById('filter-status');

let session = null;

async function render() {
  if (!session) return;
  const result = await session.query('decisions', { q: searchEl.value, status: filterStatusEl.value });
  const rows = result?.decisions ?? [];
  listEl.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'card muted';
    empty.textContent = 'No decisions recorded yet. Add your first ADR on the left.';
    listEl.append(empty);
    return;
  }
  for (const row of rows) {
    const card = document.createElement('article');
    card.className = 'card';
    const top = document.createElement('div');
    top.className = 'row';
    const title = document.createElement('strong');
    title.textContent = row.title;
    const pill = document.createElement('span');
    pill.className = 'pill';
    pill.textContent = row.status;
    top.append(title, pill);
    card.append(top);
    if (row.context) {
      const p = document.createElement('div');
      p.className = 'muted';
      p.textContent = `Context: ${row.context}`;
      card.append(p);
    }
    if (row.decision) {
      const p = document.createElement('div');
      p.textContent = row.decision;
      card.append(p);
    }
    if (row.alternatives) {
      const p = document.createElement('div');
      p.className = 'muted';
      p.textContent = `Alternatives: ${row.alternatives}`;
      card.append(p);
    }
    const actions = document.createElement('div');
    actions.className = 'row';
    for (const next of ['proposed', 'accepted', 'superseded', 'rejected']) {
      if (next === row.status) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost';
      btn.textContent = `Mark ${next}`;
      btn.onclick = () => session.command('setStatus', { id: row.id, status: next }).then(render);
      actions.append(btn);
    }
    card.append(actions);
    listEl.append(card);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!session) return;
  const data = new FormData(form);
  const id = `adr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await session.command('upsert', {
    id,
    title: String(data.get('title') ?? ''),
    status: String(data.get('status') ?? 'accepted'),
    context: String(data.get('context') ?? ''),
    decision: String(data.get('decision') ?? ''),
    alternatives: String(data.get('alternatives') ?? ''),
  });
  form.reset();
  await render();
});

searchEl.addEventListener('input', () => void render());
filterStatusEl.addEventListener('change', () => void render());

const connected = await connectConfiguredPage({ definition });
session = connected.session;
statusEl.textContent = 'Local-first · synced';
session.subscribe?.(() => void render());
await render();
