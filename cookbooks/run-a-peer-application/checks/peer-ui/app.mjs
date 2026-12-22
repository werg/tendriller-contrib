// Materialized snapshots plus separate local drafts/selection. Never append
// network arrivals to a second mutable application database.
import { applicationReady } from './deployment/bootstrap.mjs';
import { createLiveView } from '@chronolog/peer-session/browser';
/**
 * @typedef {{ text: string, author: string, opId: string, authorTimestampMs: string }} Message
 * @typedef {{ id: string, title: string, claimant: string | null, status: string }} Task
 * @typedef {{ messages: Message[], tasks: Task[] | null }} Board
 * @typedef {{ name: string, input: { text?: string, title?: string, taskId?: string }, operationId: string, pending: boolean }} Intent
 * @typedef {Awaited<typeof applicationReady>} Session
 */
/** @param {string} selector */
const $ = selector => {
  const node = document.querySelector(selector);
  if (!node) throw Error(`The page has no ${selector}`);
  return node;
};
/** @type {Map<string, HTMLLIElement>} */
const nodes = new Map();
/** @type {Session} */ let session;
/** @type {ReturnType<typeof createLiveView<Board, import('@chronolog/peer-session').LogReadView, Session['status']>>} */ let live;
/** @type {import('@chronolog/peer-session').LiveViewSnapshot<Board> | undefined} */ let snapshot;
/** @type {Intent[]} */ let references = [];
let draft = '', submitting = false, selected = location.hash.slice(1);
const storageKey = 'peer-workspace-view-v1';
try { const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}'); draft = saved.draft ?? ''; references = saved.references ?? []; } catch { /* View conveniences are optional. */ }
const saveView = () => { try { localStorage.setItem(storageKey, JSON.stringify({ draft, references })); return true; } catch { return false; } };
/** @param {unknown} failure */
const error = failure => { $('#error').hidden = !failure; $('#error').textContent = failure instanceof Error ? failure.message : ''; };
/** @type {<K extends keyof HTMLElementTagNameMap>(tag: K, value: string) => HTMLElementTagNameMap[K]} */
const element = (tag, value) => { const node = document.createElement(tag); node.textContent = value; return node; };
/** @param {import('@chronolog/peer-session').LogReadView} view @returns {Promise<Board>} */
async function derive(view) {
  const { messages } = await /** @type {Promise<{ messages: Message[] }>} */ (view.query('conversation', { query: 'conversation', arguments: null }));
  let tasks = null;
  if ((await session.describe()).queries.some(value => value.name === 'board')) tasks = await /** @type {Promise<Task[]>} */ (view.query('tasks', { query: 'board', arguments: null }));
  return { messages, tasks };
}
function detail() {
  const row = snapshot?.value.messages.find(value => value.opId === selected);
  $('#detail-empty').hidden = !!row; $('#message-detail').replaceChildren();
  if (!row) { $('#detail-empty').textContent = selected ? 'This message is not effective in the current snapshot. Its signed intent is not rewritten.' : 'Choose a message to inspect its authenticated author and signed intent.'; return; }
  for (const [label, value] of /** @type {const} */ ([['Message', row.text], ['Authenticated author', row.author], ['Op ID', row.opId], ['Signed author time', row.authorTimestampMs]])) $('#message-detail').append(element('dt', label), element('dd', value));
}
async function inspect() {
  const inspected = await Promise.all(references.map(async reference => ({ reference, state: await (await session.operations.get(reference.operationId))?.inspect() })));
  $('#operations').replaceChildren(...inspected.reverse().map(({ reference, state }) => {
    const row = element('li', ''); row.dataset.operation = reference.operationId; row.dataset.excluded = String(state?.excluded ?? false);
    row.append(element('strong', reference.input.text ?? reference.operationId), element('p', !state ? 'Intent unavailable on this device.' :
      `${state.stored ? 'Stored locally' : 'Not stored'} · ${state.materialized ? `materialized ${state.materialized.outcome}` : 'materialization pending'} · ${state.finalized ? 'finalized' : 'not finalized'}${state.excluded ? ' · excluded under the configured policy' : ''}`));
    const check = element('button', 'Retry exact intent'); check.type = 'button'; check.onclick = async () => {
      await submit(reference.name, reference.input, reference);
    }; row.append(check); return row;
  }));
}
/** @param {import('@chronolog/peer-session').LiveViewSnapshot<Board>} value */
function paint(value) {
  snapshot = value; error(null);
  const ids = new Set(value.value.messages.map(row => row.opId));
  for (const [id, node] of nodes) if (!ids.has(id)) { node.remove(); nodes.delete(id); }
  for (const row of value.value.messages) {
    let node = nodes.get(row.opId);
    if (!node) { node = element('li', ''); node.append(element('a', '')); nodes.set(row.opId, node); }
    const link = /** @type {HTMLAnchorElement} */ (node.firstChild); link.textContent = row.text; link.href = `#${row.opId}`;
    link.setAttribute('aria-current', String(selected === row.opId)); $('#conversation').append(node);
  }
  $('#message-count').textContent = String(value.value.messages.length); $('#empty').hidden = value.value.messages.length > 0;
  $('#revision').textContent = `Coherent local revision ${value.revision.digest.slice(0, 16)}`;
  $('#tasks-section').hidden = value.value.tasks === null;
  if (value.value.tasks) $('#tasks').replaceChildren(...value.value.tasks.map(({ id, title, claimant: claimed, status }) => {
    const row = element('li', `${title} · ${status}${claimed ? ' · provisionally claimed' : ''}`);
    const claim = element('button', claimed ? 'Complete task' : 'Claim task'); claim.type = 'button';
    claim.onclick = () => submit(claimed ? 'finishTask' : 'claimTask', { taskId: id }); row.append(claim); return row;
  }));
  detail(); void inspect().catch(error);
}
/** @param {string} name @param {Intent['input']} input @param {Intent} [retry] */
async function submit(name, input, retry) {
  if (submitting) return;
  submitting = true;
  updateStatus(session.status);
  const existing = retry ?? references.find(ref => ref.pending && ref.name === name && JSON.stringify(ref.input) === JSON.stringify(input));
  const reference = existing ?? { name, input, operationId: crypto.randomUUID(), pending: true };
  const clearDraft = reference.pending && name === 'postMessage';
  try {
    if (!existing) {
      references.push(reference);
      if (!saveView()) {
        references.pop();
        throw Error('Could not retain the retry ID on this device. Your draft is still in the editor.');
      }
    }
    const known = existing && await session.operations.get(reference.operationId);
    const operation = known
      ? await session.operations.retry(reference.operationId)
      : await session.command(name, input, { operationId: reference.operationId });
    if (!operation) throw Error('This device no longer holds the saved intent.');
    reference.pending = false;
    if (clearDraft && draft === input.text) {
      draft = '';
      $('#message').value = '';
    }
    saveView();
    await inspect();
    await operation.materialized();
    await live.refresh();
  } catch (failure) { error(failure); await inspect().catch(error); }
  finally { submitting = false; updateStatus(session.status); }
}
/** @param {Session['status']} status */
function updateStatus(status) {
  $('#status').textContent = `${status.canAuthor ? 'Local signing and storage ready' : 'Local signing unavailable'} · ${status.connectedPeers} connected peer(s) · local saving does not wait for finality`;
  $('#message').disabled = !status.canAuthor; $('#send').disabled = !status.canAuthor || submitting;
}
$('#message').value = draft;
$('#message').addEventListener('input', () => { draft = $('#message').value ?? ''; saveView(); });
$('#message-form').addEventListener('submit', event => { event.preventDefault(); if (draft.trim()) void submit('postMessage', { text: draft }); });
$('#task-form').addEventListener('submit', event => { event.preventDefault(); void submit('addTask', { taskId: crypto.randomUUID(), title: $('#task-title').value ?? '' }); });
addEventListener('hashchange', () => { selected = location.hash.slice(1); if (snapshot) paint(snapshot); });
try { session = await applicationReady; session.onStatus(updateStatus); live = createLiveView(session, derive, { onError: error }); live.subscribe(paint); await live.ready(); }
catch (failure) { error(failure); $('#status').textContent = 'Local application unavailable; draft retained.'; }
