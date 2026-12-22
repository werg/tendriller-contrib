import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateApiFeed } from '../snippets/private-api-feed.mjs';
import { standIn } from '../../../test/sensor-fixtures.mjs';

// The session surface the snippet uses: Chronolog's `status.connectedPeers` is a
// count (a page-log session counts its log service), and `onStatus` hears every change.
function fakeSession() {
  /** @type {{ topic: string, payload: { revision: number } }[]} */
  const sent = [];
  /** @type {Set<(status: typeof state) => void>} */
  const listeners = new Set();
  const state = { connectedPeers: 0, connectionRevision: 0, pendingOperations: 0 };
  return {
    sent,
    set(/** @type {Partial<typeof state>} */ patch) { Object.assign(state, patch); for (const listener of listeners) listener({ ...state }); },
    signals: /** @type {Pick<import('@tendriller/core/signals').Signals, 'send'>} */ (standIn({ async send(/** @type {string} */ topic, /** @type {{ revision: number }} */ payload) { sent.push({ topic, payload }); } })),
    get status() { return { ...state }; },
    onStatus(/** @type {(status: typeof state) => void} */ listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

test('private API feed pauses while unreachable, deduplicates unchanged snapshots, and resends on reconnect', async () => {
  const session = fakeSession();
  let value = { ok: true, count: 1 };
  let fetchCalls = 0;
  const feed = createPrivateApiFeed(session, {
    name: 'private-metrics',
    pollMs: 0,
    fetchData: async () => { fetchCalls++; return value; },
  });

  // No peer reached -> skips fetch & signal.
  assert.equal(await feed.pollOnce(), null);
  assert.equal(fetchCalls, 0);
  assert.equal(session.sent.length, 0);

  // The session reaches its log service -> fetches and sends revision 1.
  session.set({ connectedPeers: 1, connectionRevision: 1 });
  assert.equal(session.sent.length, 0, 'nothing to resend before the first snapshot');
  await feed.pollOnce();
  assert.equal(fetchCalls, 1);
  assert.equal(session.sent.length, 1);
  assert.equal(session.sent[0].topic, 'feed/private-metrics');
  assert.equal(session.sent[0].payload.revision, 1);

  // Unchanged reading -> skips redundant signal.
  await feed.pollOnce();
  assert.equal(fetchCalls, 2);
  assert.equal(session.sent.length, 1);

  // Changed reading -> sends revision 2.
  value = { ok: true, count: 2 };
  await feed.pollOnce();
  assert.equal(session.sent.length, 2);
  assert.equal(session.sent[1].payload.revision, 2);

  // Other status changes do not resend; a reconnect resends the latest snapshot once.
  session.set({ pendingOperations: 3 });
  session.set({ pendingOperations: 0 });
  assert.equal(session.sent.length, 2);
  session.set({ connectedPeers: 0 });
  session.set({ connectedPeers: 1, connectionRevision: 2 });
  assert.equal(session.sent.length, 3);
  assert.equal(session.sent[2].payload.revision, 2);

  feed.close();
  assert.equal(await feed.pollOnce({ force: true }), null);
});

test('a slow fetch is not overlapped and an optional watched predicate pauses polling', async () => {
  const session = fakeSession();
  session.set({ connectedPeers: 1 });
  let watching = false;
  /** @type {(data: import('@tendriller/core/signals').SignalPayload) => void} */
  let release = () => { assert.fail('No fetch is in flight.'); };
  let fetchCalls = 0;
  const feed = createPrivateApiFeed(session, {
    name: 'slow',
    pollMs: 0,
    watched: () => watching,
    fetchData: () => { fetchCalls++; return new Promise(resolve => { release = resolve; }); },
  });

  assert.equal(await feed.pollOnce(), null, 'no viewer -> no fetch');
  assert.equal(fetchCalls, 0);

  watching = true;
  const first = feed.pollOnce();
  const second = feed.pollOnce();
  assert.equal(fetchCalls, 1, 'the second poll joins the fetch in flight');
  release({ n: 1 });
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, b);
  assert.equal(a?.revision, 1);
  assert.equal(session.sent.length, 1);
  feed.close();
});
