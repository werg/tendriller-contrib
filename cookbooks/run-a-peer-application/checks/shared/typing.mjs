// Page-owned live projection. The channel verifies identity, sequence and access;
// this model owns only the typing payload, UI expiry and a bounded visible set.
/** @typedef {{ topic: string, authorId: string, sessionId: string, expiresAtMs: number, payload?: unknown }} TypingEvent */

/** @param {{ maxPeers?: number, maxTtlMs?: number }} [bounds] */
export function createTypingState({ maxPeers = 64, maxTtlMs = 2500 } = {}) {
  if (!Number.isSafeInteger(maxPeers) || maxPeers < 1 || !Number.isSafeInteger(maxTtlMs) || maxTtlMs < 1) {
    throw new Error('Typing bounds must be positive integers');
  }
  /** @type {Map<string, number>} expiry per sender session */
  const peers = new Map();
  const prune = (/** @type {number} */ now) => { for (const [key, expiry] of peers) if (expiry <= now) peers.delete(key); };
  return {
    /** @param {TypingEvent} event @param {number} now */
    update(event, now) {
      prune(now);
      const payload = /** @type {{ typing?: unknown } | null | undefined} */ (event.payload);
      if (event.topic !== 'typing' || typeof payload?.typing !== 'boolean' ||
          typeof event.authorId !== 'string' || !event.authorId || typeof event.sessionId !== 'string' || !event.sessionId ||
          !Number.isFinite(event.expiresAtMs) || event.expiresAtMs <= now) return;
      const key = JSON.stringify([event.authorId, event.sessionId]);
      peers.delete(key);
      if (!payload.typing) return;
      if (peers.size >= maxPeers) peers.delete(/** @type {string} */ (peers.keys().next().value));
      peers.set(key, Math.min(event.expiresAtMs, now + maxTtlMs));
    },
    snapshot(/** @type {number} */ now) {
      prune(now);
      return { count: peers.size, expiresAtMs: peers.size ? Math.min(...peers.values()) : null };
    },
    clear() { peers.clear(); },
  };
}

/**
 * @param {any} signals
 * @param {{ onChange: (snapshot: any) => void, signal?: AbortSignal, now?: () => number,
 *     schedule?: (run: () => void, ms: number) => any, cancel?: (timer: any) => void, maxPeers?: number, maxTtlMs?: number }} options
 */
export async function observeTyping(signals, { onChange, signal, now = Date.now,
  schedule = setTimeout, cancel = clearTimeout, ...bounds }) {
  const state = createTypingState(bounds);
  /** @type {unknown} */
  let timer;
  let stopped = false;
  const paint = () => {
    cancel(timer);
    if (stopped || signal?.aborted) return;
    const snapshot = state.snapshot(now());
    onChange(snapshot);
    if (snapshot.expiresAtMs !== null) timer = schedule(paint, Math.max(0, snapshot.expiresAtMs - now()));
  };
  try {
    for await (const event of signals.subscribe({ topics: ['typing'], mode: 'latest', signal })) {
      if (signal?.aborted) break;
      state.update(event, now());
      paint();
    }
  } finally {
    stopped = true;
    cancel(timer);
    state.clear();
    onChange(state.snapshot(now()));
  }
}
