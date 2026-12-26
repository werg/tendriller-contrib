import { mountPageForks } from '@tendriller/kit/helpers/forks-view';
import { openBrowserOwner } from '@tendriller/core/browser-owner';
import { createLiveView, createViewStore, openPictures } from '@chronolog/peer-session/browser';
import { browserProfileId } from '@tendriller/kit/helpers/browser-profile';
import { mountDevices } from '@tendriller/kit/helpers/devices-view';
import { mountGovernanceBanner } from '@tendriller/kit/helpers/governance';
import { enableHostedMcp } from '@tendriller/kit/helpers/hosted-mcp';
import { deriveKnowledge, knowledgeCommandName } from './domain.mjs';
import { currentSnapshotReads, liveViewKey, persistedSnapshot, syncState, zeroRecordState } from '@tendriller/kit/helpers/persisted-view';
import { openPageStorage } from '@tendriller/kit/helpers/page-storage';
import { visibilityLabel } from '@tendriller/kit/helpers/visibility';
import {
  adoptDesign, mountAppShell, mountSheet, mountCollection, mountFieldEditor, createAgentSuggestions, localSuggestions,
  emptyState, identityChip, setIdentityResolver, timeAgo, toast, confirmInPlace, whatsThis, badge, chip, el, icon, renderValue,
} from '@tendriller/kit/ui/design';
import { loadPublicConfiguration } from '@tendriller/kit/helpers/boot-fetch';
import { pageElement, untilLocalOpen } from '@tendriller/kit/helpers/page-element';

/** @typedef {import('./domain.mjs').Memory} Memory */
/** @typedef {import('./domain.mjs').Knowledge} Knowledge */
/** @typedef {import('@tendriller/core/browser-owner').BrowserPageSession} Session */
/** What `render` shows: a live or queried snapshot, or the persisted one. @typedef {{ revision?: object, value: Knowledge, stale?: boolean }} Shown */

// A shared memory: write down what's worth keeping, find it again by the words you remember or by what
// it meant. Every memory opens on its own page (#/memory/<id>); editing happens in a sheet (#/edit/<id>).
// Search runs inside the encrypted database on this device (full-text + vector, no server, no API key).
const $ = (/** @type {string} */ sel) => pageElement(sel);
adoptDesign(document);
const configuration = await loadPublicConfiguration({ url: new URL('./configuration.json', import.meta.url) });
// Removed from this device while the configuration loaded: start nothing more.
await untilLocalOpen();
const profileId = browserProfileId(configuration.applicationId);
// Drafts; every write is a no-op once a removal wipe starts.
const { storage, viewId } = openPageStorage({ profileId });
const local = createViewStore({ storage, applicationId: configuration.applicationId, profileId, viewId });
// Persist only the Shared view. Personal queries never enter this snapshot cache.
const viewKey = liveViewKey('knowledge-shared');
/** @param {string} k @param {Record<string, unknown> | null} fb */
const readDraft = (k, fb) => { try { return /** @type {Record<string, unknown> | null} */ (local.readDraft(k)) ?? fb; } catch { return fb; } };
const writeDraft = (/** @type {string} */ k, /** @type {unknown} */ v) => { try { local.writeDraft(v, k); } catch { /* storage closed */ } };

/** @type {Session | undefined} */ let session;
/** @type {import('@tendriller/core/browser-owner').BrowserOwnerAttachment | undefined} */ let attachment;
/** @type {import('@chronolog/peer-session/browser').LiveView<Knowledge> | undefined} */ let live;
/** @type {ReturnType<typeof currentSnapshotReads<import('@chronolog/peer-session').LogReadView, Session['status']>> | undefined} */ let reads;
/** @type {ReturnType<typeof mountDevices> | undefined} */ let devices;
/** @type {ReturnType<typeof mountPageForks> | undefined} */ let pageForks;
/** @type {ReturnType<typeof mountGovernanceBanner> | undefined} */ let govBanner;
/** @type {ReturnType<typeof enableHostedMcp> | undefined} */ let hostedMcp;
/** @type {(() => void) | undefined} */ let offChange;
/** @type {ReturnType<typeof createAgentSuggestions> | null} */ let agent = null;
/** @type {string | null} */ let me = null;
/** @type {string | null} */ let myPublicKey = null;
/** @param {string | null | undefined} key */
const isMe = key => {
  const normalized = key?.toLowerCase();
  return Boolean(normalized && (normalized === me?.toLowerCase() || normalized === myPublicKey?.toLowerCase()));
};
let canWrite = false, canReadPersonal = false;
/** @type {Session['status'] | null} */ let syncStatus = null;
/** @type {Shown | null} */ let lastSnapshot = null;
/** @type {import('@tendriller/core/log-admission').AdmissionState['members']} */ let members = [];
/** @type {string | null} */ let openError = null;
let retryNotice = '';
const params = { topic: 'memory', query: '', mode: 'hybrid', tag: '' };
/** @type {Knowledge} */ let data = { initialized: false, items: [], tags: [], total: 0 };
let viewReady = false, scopeRevision = 0, searchRevision = 0, accessRevision = 0;

// ───────────────────────────────────────── words
const MODES = [
  { id: 'hybrid', label: 'Best match', hint: 'Your words and their meaning, ranked together' },
  { id: 'keyword', label: 'Exact words', hint: 'Only memories containing your words' },
  { id: 'semantic', label: 'Similar meaning', hint: 'Close in meaning, even with different words' },
];
const STARTERS = [
  { emoji: '🧭', label: 'A decision', title: 'Decision: ', body: 'What we decided:\n\nWhy:\n\nWhat we ruled out:', tags: ['decision'] },
  { emoji: '🛠', label: 'How something works', title: 'How ', body: 'In short:\n\nSteps:\n1. ', tags: ['how-to'] },
  { emoji: '👤', label: 'About a person', title: '', body: 'Role:\nGood to know:\n', tags: ['people'] },
  { emoji: '🔗', label: 'A link worth keeping', title: '', body: 'https://\n\nWhy it matters:', tags: ['link'] },
];
/** @type {[RegExp, string][]} */
const KIND_ICONS = [[/decision|decided/i, '🧭'], [/how|guide|steps|setup/i, '🛠'], [/people|person|contact/i, '👤'], [/link|https?:/i, '🔗'],
  [/idea|maybe/i, '💡'], [/meeting|call/i, '📅'], [/bug|issue|incident/i, '🐞'], [/recipe|cook/i, '🍳'], [/travel|trip/i, '🧳'], [/password|wifi|key/i, '🔑']];
const memoryIcon = (/** @type {Memory} */ item) => {
  const hay = `${item.tags.join(' ')} ${item.title}`;
  return KIND_ICONS.find(([re]) => re.test(hay))?.[1] ?? '🧠';
};
const preview = (/** @type {Memory} */ item) => item.body.replace(/\s+/g, ' ').trim().slice(0, 160);
const when = (/** @type {Memory} */ item) => { const t = Date.parse(`${(item.updatedAt || item.createdAt || '').replace(' ', 'T')}Z`); return Number.isNaN(t) ? null : new Date(t); };
const matchWhy = (/** @type {Memory} */ item) => {
  if (!params.query || item.score == null) return null;
  const words = item.lexicalRank != null, meaning = item.vectorDistance != null;
  return words && meaning ? 'Your words, and close in meaning' : words ? 'Contains your words' : meaning ? closeness(/** @type {number} */ (item.vectorDistance)) : null;
};
// sqlite-vec cosine-style distance on normalized vectors: smaller is closer.
const closeness = (/** @type {number} */ d) => (d < 0.6 ? 'Very close in meaning' : d < 0.95 ? 'Close in meaning' : 'Loosely related');
const slug = (/** @type {string} */ text) => text.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40).replace(/-+$/, '') || 'memory';
/** What an error says, whatever was thrown. */
const reason = (/** @type {unknown} */ error) => /** @type {{ message?: string }} */ (error).message ?? String(error);
const nameOf = (/** @type {string} */ key) => {
  const normalized = key?.toLowerCase();
  if (isMe(normalized)) return 'You';
  const m = members.find(x => x.publicKey?.toLowerCase() === normalized);
  if (m?.self) return 'You';
  return m?.label && !/^(?:browser device|page creator)$/i.test(m.label) ? m.label : m?.subject === 'agent' ? 'An agent' : 'Someone';
};

// ───────────────────────────────────────── shell
$('#boot')?.remove();
const newButton = el('button.ds-btn.sm', { type: 'button', id: 'new-memory', disabled: true, title: 'Remember something', onclick: () => editor.open('new') }, icon('plus'), el('span', 'Remember something'));
const shell = mountAppShell(document.body, {
  icon: '🧠', title: document.title || 'Knowledge & AI memory', subtitle: 'Opening…', actions: [newButton],
  menu: [
    { section: 'This memory' },
    { label: 'Devices & access', hint: 'Invite people, add your phone', icon: 'devices', run: () => system.open('devices') },
    { label: 'Versions & forks', hint: 'Try changes on a copy', icon: 'branch', run: () => system.open('forks') },
    '-', { section: 'Behind the scenes' },
    { label: 'How search works', hint: 'Words, meaning, and privacy', icon: 'info', run: () => system.open('search') },
  ],
});
pageElement('.ds-apptitle p', { root: shell.header }).id = 'summary';
const main = el('div.kn-main');
shell.main.append(main);

const governance = el('div', { id: 'governance-slot' });
const connectionStatus = el('p', { id: 'connection-status', role: 'status' });
const reconnect = el('button.ds-btn.sm', { type: 'button', hidden: true, onclick: () => location.reload() }, icon('refresh'), 'Try again');
const connectionBanner = el('div.banner', { hidden: true, dataset: { tone: 'warn' } }, icon('alert'), connectionStatus, reconnect);
const viewError = el('div.banner', { id: 'view-error', hidden: true, dataset: { tone: 'warn' }, role: 'alert' });

// Scope: shared with the page, or just for the owner (encrypted to the owner's devices; agents excluded).
const scopeWho = el('span.who', { id: 'scope-visibility', 'aria-live': 'polite' });
const scope = segmented('scope', [{ id: 'memory', label: 'Shared' }, { id: 'personal', label: '🔒 Just me' }], params.topic, value => {
  params.topic = value; params.tag = '';
  clearView();
  renderScope(); void refreshSearch();
});
const scopeRow = el('div.kn-scope', scope, scopeWho);
const modes = segmented('mode', MODES, params.mode, value => { params.mode = value; void refreshSearch(); });
for (const label of modes.querySelectorAll('label')) label.title = MODES.find(m => m.id === label.querySelector('input')?.value)?.hint ?? '';
const modeRow = el('div.kn-modes', modes, whatsThis('Best match blends both: memories with your exact words, and memories that mean something similar even when they use other words. It all runs on this device; nothing you search leaves it.', { title: 'How search works' }));
const tagRow = el('div.kn-tags.ds-chips', { role: 'toolbar', 'aria-label': 'Filter by tag', id: 'tag-bar' });
main.append(governance, connectionBanner, viewError, scopeRow);

/** @type {ReturnType<typeof mountCollection<Memory>>} */
const collection = mountCollection(main, {
  items: null, label: 'Memories', noun: ['memory', 'memories'],
  search: { placeholder: 'Search by words or meaning', label: 'Search memories', remote: query => { params.query = query; void refreshSearch(); },
    emptyHint: 'Try other words, or switch to “Similar meaning”.' },
  href: (/** @type {Memory} */ item) => detail.href(item.id),
  toCard: item => ({ icon: memoryIcon(item), title: item.title, subtitle: preview(item), tags: item.tags.map(t => `#${t}`), at: when(item),
    meta: identityChip(item.author), badge: matchWhy(item) ? { text: /** @type {string} */ (matchWhy(item)), tone: 'info' } : null }),
  sorts: [
    { id: 'recent', label: 'Recently updated', compare: (a, b) => Number(when(b) ?? 0) - Number(when(a) ?? 0) || a.id.localeCompare(b.id) },
    { id: 'az', label: 'A–Z', compare: (a, b) => a.title.localeCompare(b.title) },
  ],
  empty: {
    icon: '🧠', title: 'Nothing remembered yet',
    body: 'Write down what’s worth keeping: decisions, how things work, people, links. Find it later by the words you remember or by what it meant.',
    action: { label: 'Remember something', icon: 'plus', run: () => editor.open('new') },
    suggestions: STARTERS.map(s => ({ label: `${s.emoji} ${s.label}`, run: () => startFrom(s) })),
  },
});
collection.element.id = 'results';
// The toolbar is part of every collection's own markup.
/** @type {Element} */ (collection.toolbar).after(modeRow, tagRow);

/** @param {string} name @param {{ id: string, label: string }[]} options @param {string} value @param {(id: string) => void} onChange */
function segmented(name, options, value, onChange) {
  return el('div.ds-seg', { role: 'radiogroup', 'aria-label': name === 'scope' ? 'Which memories' : 'Search by' }, options.map(o =>
    el('label', el('input', { type: 'radio', name: `kn-${name}`, value: o.id, checked: o.id === value, onchange: () => onChange(o.id) }), o.label)));
}

// ───────────────────────────────────────── a memory, opened
/** @type {import('@tendriller/kit/ui/design').Sheet} */
const detail = mountSheet({
  path: '/memory',
  title: id => byId(id)?.title ?? 'Memory',
  render(id, body, sheet) {
    let related = 0;
    const paint = () => {
      const ticket = ++related;
      body.replaceChildren(); sheet.footer.replaceChildren();
      const item = byId(id);
      if (!item) {
        sheet.setTitle('Not here right now');
        body.append(emptyState({ icon: 'search', title: 'This memory isn’t here right now',
          body: lastSnapshot ? 'It may have been deleted, or it lives in the other scope (Shared / Just me). The link still works if it comes back.' : 'Your memory is still opening…',
          action: { label: 'Back to all memories', run: () => detail.close() } }));
        return;
      }
      sheet.setTitle(item.title);
      const at = when(item);
      body.append(el('div.mem-meta', identityChip(item.author), at ? timeAgo(at) : null,
        params.topic === 'personal' ? badge('Just you', 'accent') : null));
      body.append(el('div.sheet-section', el('p.mem-body', { id: 'detail-text' }, item.body)));
      if (item.tags.length) {
        body.append(el('div.sheet-section', el('h3', 'Tags'), el('div.ds-chips', item.tags.map(t => chip(`#${t}`, { onClick: () => { detail.close(); setTag(t); } })))));
      }
      const why = matchWhy(item);
      if (why) body.append(el('div.sheet-section', el('h3', 'Why it showed up'), el('p', { style: 'margin:0' }, `${why} for “${params.query}”.`)));
      body.append(el('div.sheet-section', el('h3', 'Who can read it'),
        el('p', { style: 'margin:0' }, params.topic === 'personal' ? 'Only you, on your own devices. Agents can’t read it.' : 'Everyone on this page.')));
      // Related memories: click-through to what's near in meaning.
      const relatedBox = el('ul.related', { 'aria-label': 'Related memories' });
      const relatedSection = el('div.sheet-section', { hidden: true }, el('h3', 'Related'), relatedBox);
      body.append(relatedSection);
      void findRelated(item).then(rows => {
        if (ticket !== related || !rows.length) return;
        relatedBox.replaceChildren(...rows.map(r => el('li', el('a', { href: detail.href(r.id) }, el('span', { 'aria-hidden': 'true' }, memoryIcon(r)), el('span.t', r.title), el('span.why', closeness(r.vectorDistance ?? 1))))));
        relatedSection.hidden = false;
      });
      const dev = el('details.ds-dev', el('summary', icon('code'), 'Developer details'));
      dev.addEventListener('toggle', () => { if (dev.open && dev.childElementCount === 1) dev.append(renderValue({ id: item.id, author: item.author, created: item.createdAt, updated: item.updatedAt, embeddings: item.embedModel || 'local (on this device)', score: item.score, vectorDistance: item.vectorDistance })); });
      body.append(dev);
      const edit = el('button.ds-btn', { type: 'button', id: 'edit', disabled: !canWrite, onclick: () => editor.open(item.id) }, icon('edit'), 'Edit');
      const remove = el('button.ds-btn.ghost', { type: 'button', id: 'delete', disabled: !canWrite }, icon('trash'), 'Delete');
      remove.addEventListener('click', async () => {
        if (!(await confirmInPlace(remove, { message: `Delete “${item.title.slice(0, 40)}”?`, confirmLabel: 'Delete' }))) return;
        const before = { ...item }, topic = params.topic;
        detail.close();
        if (await run('deleteMemory', { topic, id: before.id })) {
          toast('Memory deleted', { undo: () => void run('upsertMemory', { topic, id: before.id, title: before.title, body: before.body, tags: before.tags }) });
        }
      });
      sheet.footer.append(edit, remove);
    };
    paint();
    return { update: paint, destroy() { related++; } };
  },
});
/** @param {Memory} item */
async function findRelated(item) {
  if (!session || !viewReady) return [];
  const topic = params.topic, scopeAtRead = scopeRevision;
  const query = `${item.title} ${item.body.slice(0, 400)} ${item.tags.join(' ')}`.trim();
  const view = await session.readView().catch(() => null);
  if (!view) return [];
  try {
    const value = await deriveKnowledge(view, { topic, query, mode: 'semantic', limit: 5 });
    if (scopeAtRead !== scopeRevision || !viewReady || !value) return [];
    return value.items.filter(r => r.id !== item.id && r.vectorDistance != null && r.vectorDistance < 1.1).slice(0, 3);
  } catch { return []; } finally { await view.release(); }
}
const byId = (/** @type {string} */ id) => viewReady ? data.items.find(item => item.id === id) ?? allItems.get(id) ?? null : null;
// Memories seen in the current scope, so search can hide a row without breaking its deep link.
/** @type {Map<string, Memory>} */
const allItems = new Map();

// ───────────────────────────────────────── add or edit
/** @type {import('@tendriller/kit/ui/design').Sheet} */
const editor = mountSheet({
  path: '/edit',
  title: id => (id === 'new' ? 'Remember something' : 'Edit memory'),
  render(id, body, sheet) {
    if (!viewReady || (params.topic === 'personal' && !canReadPersonal)) {
      body.append(emptyState({ icon: 'shield', title: 'This memory is not ready to edit',
        body: 'Wait for this scope to open on your device. Your saved drafts stay here.' }));
      return;
    }
    const topic = params.topic, scopeAtOpen = scopeRevision;
    const existing = id === 'new' ? null : byId(id);
    if (id !== 'new' && !existing) { body.append(emptyState({ icon: 'search', title: 'This memory isn’t here right now', body: 'It may have been deleted on another device.' })); return; }
    if (!canWrite) body.append(el('div.banner', { dataset: { tone: 'warn' } }, icon('alert'), el('p', 'This browser can read this memory but can’t add to it yet. Ask the owner for access under Devices & access.')));
    sheet.setSubtitle(params.topic === 'personal' ? 'Just for you: encrypted to your own devices.' : 'Everyone on this page can find it.');
    const draftKey = `edit:${params.topic}:${id}`;
    const startValue = pendingStarter ?? (existing ? { title: existing.title, body: existing.body, tags: existing.tags } : {});
    pendingStarter = null;
    const form = mountFieldEditor(body, {
      agent, submitLabel: existing ? 'Save changes' : 'Remember it',
      context: values => ({ app: 'knowledge memory', existingTags: data.tags.map(t => t.name).slice(0, 30), draft: values }),
      value: startValue,
      draft: { load: () => (existing ? null : readDraft(draftKey, null)), save: values => { if (!existing) writeDraft(draftKey, values); } },
      cancel: { label: 'Cancel', run: () => editor.close() },
      fields: [
        { name: 'title', label: 'Title', required: true, maxlength: 240, placeholder: 'What should be remembered?', requiredMessage: 'Give it a title so you can find it again.',
          suggest: [localSuggestions(() => [...allItems.values()], { pick: m => m.title })] },
        { name: 'body', label: 'Details', type: 'multiline', required: true, maxlength: 16384, placeholder: 'The facts, the decision, the steps, the link…', requiredMessage: 'Add a few words. Search finds memories by what they say.' },
        { name: 'tags', label: 'Tags', type: 'tags', options: data.tags.map(t => t.name), help: 'Tags group related memories. Tap one on any memory to see the rest.' },
      ],
      async onSubmit(values) {
        const requireCurrentScope = () => {
          if (!viewReady || scopeAtOpen !== scopeRevision || topic !== params.topic || (topic === 'personal' && !canReadPersonal)) {
            throw Object.assign(Error('scope unavailable'), { userMessage: 'This scope changed or is no longer available. Your draft is still saved here.' });
          }
        };
        requireCurrentScope();
        if (!canWrite) throw Object.assign(Error('read-only'), { userMessage: 'This browser can’t add memories yet. Ask the owner for access.' });
        const title = String(values.title).trim(), text = String(values.body).trim(), tags = /** @type {unknown[]} */ (values.tags ?? []).map(t => String(t).trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
        const memoryId = existing?.id ?? `${slug(title)}-${crypto.randomUUID().slice(0, 6)}`;
        // The first memory sets up the search index (full-text and vector tables) in the same breath.
        if (!data.initialized) await run('initialize', topic === 'personal' ? { topic } : null, { quiet: true });
        requireCurrentScope();
        const ok = await run('upsertMemory', { topic, id: memoryId, title, body: text, tags });
        if (!ok) throw Object.assign(Error('not saved'), { userMessage: 'Couldn’t save that. Your text is still here; try again.' });
        writeDraft(draftKey, null);
        const previous = existing ? { title: existing.title, body: existing.body, tags: existing.tags } : null;
        toast(existing ? 'Saved' : 'Remembered', { undo: () => void (previous ? run('upsertMemory', { topic, id: memoryId, ...previous }) : run('deleteMemory', { topic, id: memoryId })) });
        location.hash = detail.href(memoryId);
      },
    });
    form.element?.setAttribute?.('id', 'mem-form');
    return () => form.destroy?.();
  },
});
/** @type {{ title: string, body: string, tags: string[] } | null} */ let pendingStarter = null;
/** @param {typeof STARTERS[number]} starter */
function startFrom(starter) { writeDraft(`edit:${params.topic}:new`, null); pendingStarter = { title: starter.title, body: starter.body, tags: starter.tags }; editor.open('new'); }
// ───────────────────────────────────────── system sheets
/** @type {Record<string, [title: string, subtitle: string]>} */
const SYSTEM = {
  devices: ['Devices & access', 'Who can open this memory, and on which devices.'],
  forks: ['Versions & forks', 'Try changes on a copy, then bring them back.'],
  search: ['How search works', 'Everything runs inside this page, on your device.'],
};
let autoOpenedDevices = false;
const system = mountSheet({
  onClose(id) { if (id === 'devices') autoOpenedDevices = false; },
  path: '/system', title: id => SYSTEM[id]?.[0] ?? 'Not found',
  render(id, body, sheet) {
    if (!SYSTEM[id]) { body.append(emptyState({ icon: 'search', title: 'Nothing here', body: 'This link points to a part of the app that doesn’t exist.' })); return; }
    sheet.setSubtitle(SYSTEM[id][1]);
    if (id === 'search') {
      body.append(
        el('div.sheet-section', el('h3', 'Exact words'), el('p', { style: 'margin:0' }, 'A full-text index finds memories that contain what you typed, ranked so the best fits come first.')),
        el('div.sheet-section', el('h3', 'Similar meaning'), el('p', { style: 'margin:0' }, 'Each memory also gets a small “meaning fingerprint”. Searching compares fingerprints, so “flat tyre” can find “puncture”. A connected agent can upgrade the fingerprints for better matches.')),
        el('div.sheet-section', el('h3', 'Private by design'), el('p', { style: 'margin:0' }, 'The index lives in the same encrypted database as your memories and syncs between your devices. Searching sends nothing anywhere.')));
      return;
    }
    const node = $(`#${id}`);
    body.append(node);
    return () => $('#parking')?.append(node);
  },
});

// ───────────────────────────────────────── rendering
function clearView({ denied = false } = {}) {
  // Invalidates delayed queries and removes prior-scope plaintext from
  // lists, deep-link caches and open sheets. Saved drafts remain scope-specific.
  scopeRevision++; searchRevision++;
  viewReady = false; lastSnapshot = null; pendingStarter = null;
  data = { initialized: false, items: [], tags: [], total: 0 };
  allItems.clear(); renderTags();
  shell.setSubtitle(denied ? 'Not shared with this device' : 'Opening memories…');
  collection.setItems([]);
  if (denied) {
    collection.element.querySelector('.ds-empty')?.replaceWith(emptyState({ icon: 'shield', title: 'Just-me memories stay on the owner’s devices',
      body: 'They’re encrypted for the page owner only. Agents and other people can’t read them, and neither can this browser.' }));
  } else collection.setLoading(true);
  newButton.disabled = true;
  detail.refresh?.(); editor.refresh?.();
  renderScope();
}
/** @param {{ revision?: object, value?: Knowledge | null, stale?: boolean }} snapshot */
function render(snapshot) {
  if (!snapshot.value) { clearView(); return; }
  if (params.topic === 'personal' && !canReadPersonal) { clearView({ denied: true }); return; }
  const becameReady = !viewReady;
  viewReady = true;
  lastSnapshot = { ...snapshot, value: snapshot.value };
  data = snapshot.value;
  for (const item of data.items) allItems.set(item.id, item);
  if (!snapshot.stale) viewError.hidden = true;
  const sync = syncState(syncStatus, { stale: snapshot.stale === true });
  const zero = zeroRecordState(reads?.historyFor(snapshot) ?? null, { empty: 'Nothing remembered yet' });
  const waitingForRead = data.items.length === 0 && zero.kind !== 'empty';
  const counted = data.total === 0 && waitingForRead ? zero.text : data.initialized ? `${data.total} ${data.total === 1 ? 'memory' : 'memories'}` : 'Nothing remembered yet';
  shell.setSubtitle(sync.text ? `${counted} · ${sync.text}` : counted);
  $('#summary').dataset.sync = sync.kind;
  renderTags();
  if (waitingForRead) {
    collection.setItems([]);
    collection.element.querySelector('.ds-empty')?.replaceWith(emptyState({ icon: zero.kind === 'unknown' ? 'offline' : 'cloud', title: zero.kind === 'joining' ? 'Waiting to join' : zero.kind === 'unknown' ? 'Offline for now' : 'Fetching memories…', body: zero.text }));
  } else collection.setItems(data.items);
  renderScope();
  detail.refresh?.();
  if (becameReady) editor.refresh?.();
}
function renderTags() {
  tagRow.replaceChildren(...(data.tags.length ? [chip('All tags', { pressed: !params.tag, onClick: () => setTag('') }),
    ...data.tags.slice(0, 24).map(t => chip(`#${t.name}`, { pressed: params.tag === t.name, count: t.count, onClick: () => setTag(params.tag === t.name ? '' : t.name) }))] : []));
  tagRow.hidden = !data.tags.length;
}
/** @param {string} tag */
function setTag(tag) { params.tag = tag; renderTags(); void refreshSearch(); }
function renderScope() {
  for (const input of scope.querySelectorAll('input')) input.checked = input.value === params.topic;
  newButton.disabled = !viewReady || !canWrite || (params.topic === 'personal' && !canReadPersonal);
  if (!session) { scopeWho.replaceChildren(); return; }
  const topic = params.topic, scopeAtRead = scopeRevision, accessAtRead = accessRevision;
  try {
    const vis = session.groups?.visibility?.(topic);
    void Promise.resolve(vis).then(value => {
      if (topic !== params.topic || scopeAtRead !== scopeRevision || accessAtRead !== accessRevision) return;
      scopeWho.replaceChildren(icon(topic === 'personal' ? 'shield' : 'user'), el('span', value ? `${visibilityLabel(/** @type {import('@tendriller/kit/helpers/visibility').Visibility} */ (value))} can read these` : topic === 'personal' ? 'Only you can read these' : 'Everyone on this page can read these'));
    }).catch(() => {});
  } catch { /* visibility unavailable */ }
}
function renderConnection() {
  let text = '', tone = null;
  if (openError) { text = `Couldn’t open your memory: ${openError}. Nothing is lost; try again.`; tone = 'danger'; }
  else if (retryNotice) { text = retryNotice; tone = 'warn'; }
  else if (session && !canWrite) { text = 'You can search and read this memory, but this browser can’t add to it yet.'; tone = 'info'; }
  connectionStatus.textContent = text;
  connectionStatus.dataset.ready = session && !openError ? (canWrite ? 'author' : 'read') : '';
  connectionBanner.hidden = !tone; connectionBanner.dataset.tone = tone ?? ''; reconnect.hidden = !openError;
}

// ───────────────────────────────────────── data
async function refreshAccess() {
  if (!session) return;
  const ticket = ++accessRevision;
  const adm = /** @type {import('@tendriller/core/log-admission').AdmissionState | null} */ (await session.extensions.call('admission.state', []).catch(() => null));
  const vis = /** @type {{ canRead?: boolean } | null | undefined} */ (await Promise.resolve(session.groups?.visibility?.('personal')).catch(() => null));
  if (ticket !== accessRevision) return;
  const previouslyPersonal = canReadPersonal;
  canWrite = session.status.canAuthor;
  members = Array.isArray(adm?.members) ? adm.members : members;
  canReadPersonal = vis?.canRead === true;
  if (params.topic === 'personal' && previouslyPersonal !== canReadPersonal) {
    clearView({ denied: !canReadPersonal });
    if (canReadPersonal) void refreshSearch();
  }
  renderScope(); renderConnection();
}
async function refreshSearch() {
  if (!session) return;
  if (params.topic === 'personal' && !canReadPersonal) {
    viewError.hidden = true; clearView({ denied: true });
    return;
  }
  const ticket = ++searchRevision, scopeAtRead = scopeRevision, queryParams = { ...params, limit: 60 };
  /** @type {import('@chronolog/peer-session').LogReadView | undefined} */ let view;
  try {
    view = await /** @type {NonNullable<typeof reads>} */ (reads).readView();
    const value = await deriveKnowledge(view, queryParams);
    if (ticket === searchRevision && scopeAtRead === scopeRevision) render({ revision: view.revision, value });
  } catch (error) { if (ticket === searchRevision && scopeAtRead === scopeRevision) showViewError(error); }
  finally { await view?.release(); }
}
/** @param {unknown} error */
function showViewError(error) {
  viewError.hidden = false;
  viewError.replaceChildren(icon('alert'), el('p', 'Couldn’t refresh your memories. What you see may be out of date; you can keep writing.', el('small', reason(error))),
    el('button.ds-btn.sm.secondary', { type: 'button', onclick: () => void refreshSearch() }, icon('refresh'), 'Try again'));
}
/**
 * @param {string} name
 * @param {{ topic?: string, [field: string]: unknown } | null} input
 * @returns {Promise<boolean>}
 */
async function run(name, input, { quiet = false } = {}) {
  if (!session) return false;
  try {
    const { topic = 'memory', ...args } = input ?? {};
    const op = await session.command(knowledgeCommandName(name, topic), input === null ? null : args, { operationId: crypto.randomUUID() });
    const inspected = await op.inspect();
    if (inspected.materialized?.outcome === 'rejected' && !quiet) {
      toast(/rls/i.test(inspected.materialized.rejectionCode ?? '') ? 'Only the person who wrote it (or someone they allowed) can change that.' : 'That change didn’t go through. Nothing was lost.', { tone: 'danger' });
      return false;
    }
    await refreshSearch();
    return true;
  } catch (error) {
    if (!quiet) toast(`Couldn’t save: ${reason(error)}`, { tone: 'danger' });
    return false;
  }
}

// Stale-while-revalidate first paint: this device's last snapshot, before the Worker opens.
void persistedSnapshot(viewKey, profileId).then(saved => { if (saved && !live?.snapshot && params.topic === 'memory') try { render(/** @type {Shown} */ (saved)); } catch { /* repainted by the live view */ } });

try {
  attachment = await openBrowserOwner({
    workerUrl: new URL('./worker.mjs', import.meta.url), profileId, applicationId: configuration.applicationId, configuration,
    context: { viewId }, timeoutMs: 30_000,
    // Transient failures (host unreachable, 429, 5xx, timeouts) retry by themselves.
    onRetry: ({ delayMs }) => { retryNotice = `Can’t reach the server. Trying again in ${Math.ceil(delayMs / 1000)} s.`; renderConnection(); },
  });
  retryNotice = '';
  session = attachment.session;
  const sessionIdentity = /** @type {{ id?: string, publicKey: string }} */ (session.identity);
  const sessionId = /** @type {{ id?: string }} */ (session).id;
  me = sessionIdentity.id ?? sessionId ?? session.identity.publicKey;
  myPublicKey = session.identity.publicKey;
  const current = reads = currentSnapshotReads(session);
  setIdentityResolver(key => {
    const normalized = key?.toLowerCase();
    if (isMe(normalized)) return { name: 'You' };
    const m = members.find(x => x.publicKey?.toLowerCase() === normalized);
    if (m?.self) return { name: 'You' };
    return m ? { name: nameOf(key) === 'Someone' ? undefined : nameOf(key), kind: m.subject === 'agent' ? 'agent' : 'person' } : null;
  });
  syncStatus = session.status ?? null;
  // Lets the runtime observe this device's admission (confirmed-removal wipe) and host delivery (durable storage).
  window.tendril?.transport?.install(session);
  shell.bindSession(session, { stale: () => lastSnapshot?.stale === true });
  agent = createAgentSuggestions(session);
  govBanner = mountGovernanceBanner({ root: governance, session });
  hostedMcp = enableHostedMcp({ session, label: 'Knowledge & AI memory' });
  devices = mountDevices({ root: $('#devices'), session, configuration, onAttention: () => { if (!document.querySelector('dialog[open] #devices')) { autoOpenedDevices = true; system.open('devices'); } },
    onAttentionEnd: () => { if (autoOpenedDevices && document.querySelector('dialog[open] #devices')) { autoOpenedDevices = false; system.close(); } } });
  pageForks = mountPageForks({ root: $('#forks'), session, configuration: /** @type {import('@tendriller/core/browser-forks').BrowserForkConfiguration} */ (configuration) });
  session.onStatus?.(status => {
    const changed = syncState(status).kind !== syncState(syncStatus).kind || (status.extensions?.history ?? null) !== (syncStatus?.extensions?.history ?? null);
    syncStatus = status;
    const historyChanged = current.updateHistory(status.extensions?.history ?? null);
    if (historyChanged && status.extensions?.history === 'current' && live) void current.refresh(live).then(() => { if (lastSnapshot) render(lastSnapshot); }).catch(() => {});
    void refreshAccess();
    if ((changed || historyChanged) && lastSnapshot) render(lastSnapshot);
  });
  // The first result renders as soon as the session can read it; nothing here waits for admission.
  // The shipped types of the reads and the live view disagree about onChange's argument.
  live = createLiveView(/** @type {Parameters<typeof createLiveView<Knowledge>>[0]} */ (current), view => deriveKnowledge(view, { topic: 'memory', query: '', tag: '', mode: 'hybrid', limit: 60 }), {
    pictures: openPictures({ profileId, logId: configuration.applicationId, account: me }), onError: showViewError,
  });
  live.subscribe(snapshot => { if (params.topic === 'memory' && !params.query && !params.tag && params.mode === 'hybrid') render(snapshot); else void refreshSearch(); });
  await refreshAccess();
  renderConnection();
  offChange = session.onChange?.(() => { void refreshAccess(); });
} catch (error) {
  openError = reason(error); renderConnection();
  collection.setError({ title: 'Couldn’t open your memory', detail: 'Nothing is lost. This is usually a hiccup; try again.', retry: () => location.reload() });
}
let shutDown = false;
function shutdown() { if (shutDown) return; shutDown = true; offChange?.(); live?.close(); devices?.close(); pageForks?.close(); govBanner?.destroy(); hostedMcp?.close(); agent?.destroy?.(); void attachment?.detach().catch(() => {}); }
window.addEventListener('pagehide', event => { if (!event.persisted) shutdown(); });
// A removal wipe (or "Sign out and remove") replaces this document: stop every view and listener first.
window.tendril?.local?.onClose?.(shutdown);
