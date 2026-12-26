import { openBrowserOwner } from '@tendriller/core/browser-owner';
import type { BrowserPageSession } from '@tendriller/core/browser-owner';
import { loadPublicConfiguration } from '@tendriller/kit/helpers/boot-fetch';
import type { PageConfiguration } from '@tendriller/kit/helpers/boot-fetch';
import { browserProfileId } from '@tendriller/kit/helpers/browser-profile';
import { openPageStorage } from '@tendriller/kit/helpers/page-storage';
import { mountDevices } from '@tendriller/kit/helpers/devices-view';
import {
  adoptDesign, mountAppShell, mountSheet, mountSmartInput, emptyState,
  badge, chip, confirmInPlace, toast, el, icon,
} from '@tendriller/kit/ui/design';
import './domain.ts';

adoptDesign(document);
document.getElementById('boot')?.remove();

interface Habit {
  id: string;
  name: string;
}

interface Checkin {
  habit_id: string;
  day: string;
}

const STARTERS = ['Walk 30 minutes', 'Read 20 pages', 'Drink 2L water', 'Stretch 10 minutes'];
let session: BrowserPageSession | null = null;
let configuration: PageConfiguration | null = null;
let habits: Habit[] = [];
let checkins: Checkin[] = [];

/** The open session. Sheets can be used while it is still opening. */
function opened(): BrowserPageSession {
  if (!session) throw Error('Your tracker is still opening');
  return session;
}

const shell = mountAppShell(document.body, {
  icon: '🌿',
  title: document.title || 'Daily Habits',
  subtitle: 'Connecting…',
  menu: [
    { section: 'This tracker' },
    { label: 'Devices & access', hint: 'Add your phone or share a routine', icon: 'devices', run: () => systemSheet.open('devices') },
  ],
});

const systemSheet = mountSheet({
  path: '/system',
  title: () => 'Devices & access',
  render(_id, body) {
    if (!session) return;
    const handle = mountDevices({ root: body, session, pageUrl: location.href, configuration, onAttention: () => systemSheet.open('devices') });
    return () => handle?.close?.();
  },
});

const detailSheet = mountSheet({
  path: '/habit',
  title: id => habits.find(h => h.id === id)?.name ?? 'Habit',
  render(id, body, sheet) {
    const habit = habits.find(h => h.id === id);
    if (!habit) {
      body.append(el('p.ds-muted', 'This habit has been archived.'));
      return;
    }
    const doneDays = checkins.filter(c => c.habit_id === habit.id).map(c => c.day).sort().reverse();
    body.append(
      el('div.ds-card',
        el('div', badge(`${doneDays.length} total check-in${doneDays.length === 1 ? '' : 's'}`, doneDays.length ? 'ok' : 'neutral')),
        el('p.ds-muted', { style: 'margin:.5rem 0 0' }, doneDays.length ? `Latest check-in: ${doneDays[0]}` : 'No check-ins yet — tap any day in the grid.'),
      ),
    );
    const archiveBtn = el('button.ds-btn.danger.secondary', {
      type: 'button',
      onclick: async () => {
        if (!(await confirmInPlace(archiveBtn, { message: `Archive “${habit.name}”?`, confirmLabel: 'Archive', cancelLabel: 'Keep' }))) return;
        await opened().command('archive', { id: habit.id });
        detailSheet.close();
        toast(`Archived “${habit.name}”`);
        await render();
      },
    }, 'Archive habit');
    sheet.footer.append(archiveBtn);
  },
});

const stack = el('div.habit-stack');
const composerCard = el('section.ds-card.habit-composer');
const form = el('form', {
  onsubmit: async (event: Event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name || !session) return;
    const id = `hab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    await opened().command('addHabit', { id, name });
    input.setValue('');
    toast(`Added “${name}”`);
    await render();
  },
});
const input = mountSmartInput(form, {
  id: 'habit-name',
  label: 'Add a daily habit',
  placeholder: 'Walk 30 minutes, read 20 pages…',
  maxlength: 120,
  onSubmit: () => form.requestSubmit(),
});
const starterRow = el('div.ds-chips', STARTERS.map(label => chip(label, {
  onClick: () => { input.setValue(label); form.requestSubmit(); },
})));
form.append(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap;margin-top:.55rem' },
  starterRow,
  el('button.ds-btn.sm', { type: 'submit' }, icon('plus'), el('span', 'Add habit')),
));
composerCard.append(form);

const boardCard = el('section.ds-card');
stack.append(composerCard, boardCard);
shell.main.append(stack);

function lastSevenDays(): { iso: string; label: string; dayNum: number }[] {
  const days: { iso: string; label: string; dayNum: number }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    days.push({
      iso: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      dayNum: d.getDate(),
    });
  }
  return days;
}

async function render(): Promise<void> {
  if (!session) return;
  const { value: res } = (await session.query('board')) as { value: { habits?: Habit[]; checkins?: Checkin[] } };
  habits = res.habits ?? [];
  checkins = res.checkins ?? [];
  const doneSet = new Set(checkins.map(c => `${c.habit_id}:${c.day}`));
  boardCard.replaceChildren();
  if (!habits.length) {
    boardCard.append(emptyState({
      icon: '🌿',
      title: 'No habits tracked yet',
      body: 'Start small — pick one routine above or type your own.',
      suggestions: STARTERS.map(label => ({ label, run: () => { input.setValue(label); form.requestSubmit(); } })),
    }));
    return;
  }
  const days = lastSevenDays();
  const table = el('table.habit-table');
  table.append(
    el('thead', el('tr',
      el('th', 'Habit'),
      ...days.map(d => el('th', `${d.label} ${d.dayNum}`)),
    )),
    el('tbody', habits.map(habit => el('tr',
      el('td', el('a.habit-name-link', { href: detailSheet.href(habit.id) }, habit.name)),
      ...days.map(d => {
        const isDone = doneSet.has(`${habit.id}:${d.iso}`);
        return el('td', el('button.habit-cell', {
          type: 'button',
          dataset: { done: isDone ? '1' : '0' },
          'aria-pressed': String(isDone),
          'aria-label': `${habit.name} on ${d.iso}`,
          onclick: async () => {
            await opened().command('toggle', { habitId: habit.id, day: d.iso, done: !isDone });
            await render();
          },
        }, isDone ? '✓' : '·'));
      }),
    ))),
  );
  boardCard.append(el('div.habit-table-wrap', table));
}

configuration = await loadPublicConfiguration({ url: new URL('./configuration.json', import.meta.url) });
const profileId = browserProfileId(configuration.applicationId);
const { viewId } = openPageStorage({ profileId });
const attachment = await openBrowserOwner({
  workerUrl: new URL('./worker.mjs', import.meta.url),
  profileId,
  applicationId: configuration.applicationId,
  configuration,
  context: { viewId },
  timeoutMs: 30_000,
});
session = attachment.session;
shell.setSubtitle('Offline-first weekly routines');
shell.bindSession(session);
session.onChange?.(() => void render());
await render();
