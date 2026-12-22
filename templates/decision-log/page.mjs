import { openBrowserOwner } from '@tendriller/core/browser-owner';
import { loadPublicConfiguration } from '@tendriller/kit/helpers/boot-fetch';
import { browserProfileId } from '@tendriller/kit/helpers/browser-profile';
import { openPageStorage } from '@tendriller/kit/helpers/page-storage';
import { mountDevices } from '@tendriller/kit/helpers/devices-view';
import {
  adoptDesign, mountAppShell, mountSheet, mountCollection, mountFieldEditor,
  badge, confirmInPlace, toast, el, icon,
} from '@tendriller/kit/ui/design';
import { definition } from './domain.mjs';

adoptDesign(document);
document.getElementById('boot')?.remove();

/** @typedef {{ id: string, title: string, status: string, context?: string, decision?: string, alternatives?: string, updated_at?: number }} Decision */

/** @type {Record<string, string>} */
const STATUS_TONE = { accepted: 'ok', proposed: 'info', superseded: 'warn', rejected: 'danger' };
/** @type {Record<string, string>} */
const STATUS_LABELS = { proposed: 'Proposed', accepted: 'Accepted', superseded: 'Superseded', rejected: 'Rejected' };

/** @type {import('@tendriller/core/browser-owner').BrowserPageSession | null} */
let session = null;
/** @type {import('@tendriller/kit/helpers/boot-fetch').PageConfiguration | null} */
let configuration = null;
/** @type {Decision[]} */
let decisions = [];

/** The open session. Sheets can be used while it is still opening. */
function opened() {
  if (!session) throw Error('Your log is still opening');
  return session;
}

const newBtn = el('button.ds-btn.sm', { type: 'button', onclick: () => composeSheet.open('new') }, icon('plus'), el('span', 'New decision'));

const shell = mountAppShell(document.body, {
  icon: '🧭',
  title: document.title || 'Decision Log',
  subtitle: 'Connecting…',
  actions: [newBtn],
  menu: [
    { section: 'This log' },
    { label: 'Devices & access', hint: 'Invite teammates, add your phone', icon: 'devices', run: () => systemSheet.open('devices') },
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
  path: '/decision',
  title: id => decisions.find(d => d.id === id)?.title ?? 'Decision',
  render(id, body, sheet) {
    const row = decisions.find(d => d.id === id);
    if (!row) {
      body.append(el('p.ds-muted', 'This decision was removed.'));
      return;
    }
    const stack = el('div.adr-stack');
    stack.append(el('div', badge(STATUS_LABELS[row.status] ?? row.status, STATUS_TONE[row.status] ?? 'neutral')));
    if (row.context) stack.append(el('div.adr-section', el('small', 'Context'), el('p', row.context)));
    if (row.decision) stack.append(el('div.adr-section', el('small', 'Decision'), el('p', row.decision)));
    if (row.alternatives) stack.append(el('div.adr-section', el('small', 'Alternatives considered'), el('p', row.alternatives)));

    const transitionRow = el('div.adr-status-row');
    for (const next of ['proposed', 'accepted', 'superseded', 'rejected']) {
      if (next === row.status) continue;
      transitionRow.append(el('button.ds-btn.secondary.sm', {
        type: 'button',
        onclick: async () => {
          await opened().command('setStatus', { id: row.id, status: next });
          toast(`Marked ${STATUS_LABELS[next].toLowerCase()}`);
          await render();
          detailSheet.refresh?.();
        },
      }, `Mark ${STATUS_LABELS[next]}`));
    }
    stack.append(el('div.adr-section', el('small', 'Status transition'), transitionRow));
    body.append(stack);

    const delBtn = el('button.ds-btn.danger.secondary', {
      type: 'button',
      onclick: async () => {
        if (!(await confirmInPlace(delBtn, { message: `Delete “${row.title}”?`, confirmLabel: 'Delete', cancelLabel: 'Keep' }))) return;
        await opened().command('remove', { id: row.id });
        detailSheet.close();
        toast('Decision deleted');
        await render();
      },
    }, 'Delete');
    sheet.footer.append(delBtn);
  },
});

const composeSheet = mountSheet({
  path: '/new',
  title: () => 'Record a decision',
  render(_id, body) {
    const editor = mountFieldEditor(body, {
      submitLabel: 'Save decision',
      fields: [
        { name: 'title', label: 'Title', required: true, placeholder: 'Use SQLite-CAS for offline full-text search' },
        { name: 'status', label: 'Status', type: 'choice', options: ['proposed', 'accepted', 'superseded', 'rejected'] },
        { name: 'context', label: 'Context', type: 'multiline', placeholder: 'Why are we making this decision now?' },
        { name: 'decision', label: 'Decision', type: 'multiline', placeholder: 'What did we decide?' },
        { name: 'alternatives', label: 'Alternatives considered', type: 'multiline', placeholder: 'What else did we weigh?' },
      ],
      // The initial choice goes in `value`: the editor's fields have no `default`.
      value: { status: 'accepted' },
      async onSubmit(values) {
        const id = `adr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        await opened().command('upsert', {
          id,
          title: String(values.title ?? '').trim(),
          status: String(values.status ?? 'accepted'),
          context: String(values.context ?? '').trim(),
          decision: String(values.decision ?? '').trim(),
          alternatives: String(values.alternatives ?? '').trim(),
        });
        composeSheet.close();
        toast('Decision saved');
        await render();
      },
    });
    return () => editor?.destroy?.();
  },
});

const list = mountCollection(shell.main, {
  items: null,
  href: (/** @type {Decision} */ row) => detailSheet.href(row.id),
  toCard: row => ({
    title: row.title,
    subtitle: row.decision || row.context || 'No summary yet',
    icon: '🧭',
    at: row.updated_at ? new Date(row.updated_at) : null,
    badge: { text: STATUS_LABELS[row.status] ?? row.status, tone: STATUS_TONE[row.status] ?? 'neutral' },
  }),
  search: { placeholder: 'Search decisions, context, or rationale…', fields: row => [row.title, row.context ?? '', row.decision ?? '', row.alternatives ?? ''] },
  filters: [
    { id: 'all', label: 'All' },
    { id: 'accepted', label: 'Accepted', test: r => r.status === 'accepted' },
    { id: 'proposed', label: 'Proposed', test: r => r.status === 'proposed' },
    { id: 'superseded', label: 'Superseded', test: r => r.status === 'superseded' },
  ],
  sorts: [
    { id: 'recent', label: 'Recently updated', compare: (a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0) },
    { id: 'title', label: 'Title A–Z', compare: (a, b) => String(a.title).localeCompare(String(b.title)) },
  ],
  noun: ['decision', 'decisions'],
  empty: {
    icon: '🧭',
    title: 'No decisions recorded yet',
    body: 'Capture what your team decided, why it mattered, and what alternatives were ruled out.',
    action: { label: 'Record first decision', icon: 'plus', run: () => composeSheet.open('new') },
  },
});

async function render() {
  if (!session) return;
  const { value: result } = /** @type {{ value?: { decisions?: Decision[] } }} */ (await session.query('list', {}));
  decisions = result?.decisions ?? [];
  list.setItems(decisions);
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
shell.setSubtitle(configuration?.params?.team ? `${configuration.params.team} · Local-first ADR log` : 'Local-first ADR log');
shell.bindSession(session);
session.onChange?.(() => void render());
await render();
