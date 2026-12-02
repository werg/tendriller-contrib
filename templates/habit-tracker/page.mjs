import { connectConfiguredPage } from '@tendriller/kit/connection';
import { definition } from './domain.mjs';

const statusEl = document.getElementById('status');
const boardEl = document.getElementById('board');
const addForm = document.getElementById('add-form');

let session = null;

function lastSevenDays() {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

async function render() {
  if (!session) return;
  const { habits = [], checkins = [] } = (await session.query('habits')) ?? {};
  const doneSet = new Set(checkins.map(c => `${c.habit_id}:${c.day}`));
  const days = lastSevenDays();
  boardEl.replaceChildren();
  if (!habits.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No habits yet. Add one above to start your streak.';
    boardEl.append(empty);
    return;
  }
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  const nameTh = document.createElement('th');
  nameTh.textContent = 'Habit';
  hr.append(nameTh);
  for (const day of days) {
    const th = document.createElement('th');
    th.textContent = day.slice(5);
    hr.append(th);
  }
  thead.append(hr);
  table.append(thead);
  const tbody = document.createElement('tbody');
  for (const habit of habits) {
    const tr = document.createElement('tr');
    const nameTd = document.createElement('td');
    nameTd.textContent = habit.name;
    tr.append(nameTd);
    for (const day of days) {
      const td = document.createElement('td');
      const key = `${habit.id}:${day}`;
      const isDone = doneSet.has(key);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell-btn';
      btn.dataset.done = isDone ? '1' : '0';
      btn.setAttribute('aria-label', `${habit.name} on ${day}`);
      btn.textContent = isDone ? '✓' : '';
      btn.onclick = () => session.command('toggle', { habitId: habit.id, day, done: !isDone }).then(render);
      td.append(btn);
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  boardEl.append(table);
}

addForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!session) return;
  const data = new FormData(addForm);
  const id = `hab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await session.command('addHabit', { id, name: String(data.get('name') ?? '') });
  addForm.reset();
  await render();
});

const connected = await connectConfiguredPage({ definition });
session = connected.session;
statusEl.textContent = 'Local-first · synced';
session.subscribe?.(() => void render());
await render();
