// SPDX-License-Identifier: MIT
// Runnable verification check for the edit-page-copy-inline cookbook:
// verifies HTML escaping, safe inline Markdown, key/size bounds, and admin-only reducer authority.
import test from 'node:test';
import assert from 'node:assert/strict';

const KEY_RE = /^[A-Za-z0-9._-]{1,128}$/u;

function escapeCopyHtml(/** @type {unknown} */ value) {
  return String(value ?? '')
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;');
}

/** @param {unknown} raw @param {Record<string, unknown>} [vars] */
function renderCopyHtml(raw, vars = {}) {
  let out = String(raw ?? '');
  for (const [k, v] of Object.entries(vars)) {
    if (v !== undefined && v !== null) out = out.replaceAll(`{${k}}`, String(v));
  }
  return escapeCopyHtml(out)
    .replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/`([^`]+)`/gu, '<code>$1</code>');
}

/**
 * @typedef {{ entries: Record<string, string>, updatedAtMs: number }} CopyState
 * @param {CopyState | null | undefined} state
 * @param {{ author: string, authorTimestampMs?: number, payload?: { command?: string, arguments?: { key?: unknown, value?: unknown } } }} tx
 * @param {{ can?: (role: string, author: string) => boolean }} ctx
 * @returns {{ ok: boolean, code?: string, state?: CopyState }}
 */
function reduceCopy(state, tx, ctx, { maxKeys = 256, maxLen = 8192 } = {}) {
  if (!ctx?.can?.('administrator', tx.author)) return { ok: false, code: 'copy:admin_only' };
  const cmd = tx.payload?.command;
  const args = tx.payload?.arguments ?? {};
  /** @type {Record<string, string>} */
  const entries = { ...(state?.entries ?? {}) };
  if (cmd === 'setCopy') {
    if (typeof args.key !== 'string' || !KEY_RE.test(args.key) || ['__proto__', 'constructor', 'prototype'].includes(args.key)) {
      return { ok: false, code: 'copy:invalid_key' };
    }
    if (typeof args.value !== 'string' || args.value.length > maxLen) return { ok: false, code: 'copy:invalid_value' };
    if (!Object.hasOwn(entries, args.key) && Object.keys(entries).length >= maxKeys) return { ok: false, code: 'copy:limit_reached' };
    entries[args.key] = args.value;
    return { ok: true, state: { entries, updatedAtMs: Number(tx.authorTimestampMs) || 0 } };
  }
  if (cmd === 'resetCopy') {
    if (typeof args.key !== 'string' || !KEY_RE.test(args.key)) return { ok: false, code: 'copy:invalid_key' };
    delete entries[args.key];
    return { ok: true, state: { entries, updatedAtMs: Number(tx.authorTimestampMs) || 0 } };
  }
  if (cmd === 'resetAllCopy') return { ok: true, state: { entries: {}, updatedAtMs: Number(tx.authorTimestampMs) || 0 } };
  return { ok: false, code: 'copy:unknown_command' };
}

test('inline copy escapes raw HTML while supporting bold, code, and variable interpolation', () => {
  const html = renderCopyHtml('Try **`help`** on {app} <script>alert(1)</script>', { app: '<b>Chronolog OS</b>' });
  assert.equal(html, 'Try <strong><code>help</code></strong> on &lt;b&gt;Chronolog OS&lt;/b&gt; &lt;script&gt;alert(1)&lt;/script&gt;');
  assert.doesNotMatch(html, /<script|<b\b/u);
});

test('copy reducer refuses non-administrators, invalid keys, and oversized values while accepting owner edits', () => {
  const ctx = { can: (/** @type {string} */ role, /** @type {string} */ author) => role === 'administrator' && author === 'owner' };
  const tx = (/** @type {string} */ author, /** @type {string} */ command, /** @type {{ key: string, value?: string }} */ args, ts = 100) => ({ author, authorTimestampMs: ts, payload: { command, arguments: args } });

  assert.deepEqual(reduceCopy(null, tx('guest', 'setCopy', { key: 'welcome.hero.title', value: 'Defaced' }), ctx), {
    ok: false, code: 'copy:admin_only',
  });
  assert.deepEqual(reduceCopy(null, tx('owner', 'setCopy', { key: 'bad key', value: 'x' }), ctx), {
    ok: false, code: 'copy:invalid_key',
  });
  assert.deepEqual(reduceCopy(null, tx('owner', 'setCopy', { key: 'welcome.hero.title', value: 'x'.repeat(20) }), ctx, { maxLen: 10 }), {
    ok: false, code: 'copy:invalid_value',
  });

  const s1 = reduceCopy(null, tx('owner', 'setCopy', { key: 'welcome.hero.title', value: 'Shared **UNIX**' }, 10), ctx);
  assert.equal(s1.ok, true);
  assert.equal(s1.state?.entries['welcome.hero.title'], 'Shared **UNIX**');

  const s2 = reduceCopy(s1.state, tx('owner', 'resetCopy', { key: 'welcome.hero.title' }, 20), ctx);
  assert.deepEqual(s2.state?.entries, {});
});
