// Native private-API data feed poller over authenticated live signals.
// Keeps API keys/local access on the native host, pauses polling while the
// session reaches no peer, skips unchanged payloads, and writes zero durable records.
//
// `session.status.connectedPeers` counts the peers the session reaches; a page-log
// session counts the page's log service, which relays signals, as its one peer.
// It says the feed can be delivered, not that a browser is watching. Pass
// `watched` to pause on your own viewer-presence signal as well.

/**
 * @typedef {import('@tendriller/core/signals').SignalPayload} SignalPayload
 * @typedef {{ connectedPeers?: number, connectionRevision?: number }} FeedStatus
 * @typedef {{ signals: Pick<import('@tendriller/core/signals').Signals, 'send'>, status?: FeedStatus,
 *     onStatus?: (listener: (status: FeedStatus) => void) => () => void }} FeedSession
 * @typedef {{ feed: string, revision: number, fetchedAtMs: number, data: SignalPayload }} FeedSnapshot
 */
/**
 * @param {FeedSession} session
 * @param {{ name?: string, fetchData?: (options: { signal: AbortSignal }) => SignalPayload | Promise<SignalPayload>, pollMs?: number, ttlMs?: number,
 *     watched?: () => boolean, signal?: AbortSignal }} [options]
 */
export function createPrivateApiFeed(session, {
  name,
  fetchData,
  pollMs = 5_000,
  ttlMs = 30_000,
  watched = () => true,
  signal,
} = {}) {
  if (!session?.signals || typeof fetchData !== 'function' || !name) {
    throw new TypeError('createPrivateApiFeed requires session, name, and fetchData');
  }
  const stop = new AbortController();
  const lifetime = signal ? AbortSignal.any([stop.signal, signal]) : stop.signal;
  /** @type {string | null} */ let lastSerialized = null;
  let revision = 0;
  /** @type {FeedSnapshot | null} */ let latest = null;
  /** @type {Promise<FeedSnapshot | null> | null} */ let inFlight = null;

  const peerCount = (/** @type {FeedStatus | undefined} */ status) => Number(status?.connectedPeers ?? 0);
  const deliverable = () => peerCount(session.status) > 0;
  const send = (/** @type {FeedSnapshot} */ snapshot) => session.signals.send(`feed/${name}`, snapshot, { ttlMs, signal: lifetime });

  const poll = async (/** @type {boolean} */ force) => {
    const data = await fetchData({ signal: lifetime });
    if (lifetime.aborted) return null;
    const serialized = JSON.stringify(data);
    if (!force && serialized === lastSerialized) return latest;
    lastSerialized = serialized;
    latest = { feed: name, revision: ++revision, fetchedAtMs: Date.now(), data };
    await send(latest);
    return latest;
  };

  // One fetch at a time: a slow API must not overlap polls and reorder revisions.
  const pollOnce = ({ force = false } = {}) => {
    if (lifetime.aborted) return Promise.resolve(null);
    if (!force && !(deliverable() && watched())) return Promise.resolve(null);
    if (inFlight) return inFlight;
    inFlight = poll(force).finally(() => { inFlight = null; });
    return inFlight;
  };

  const timer = pollMs > 0 ? setInterval(() => { void pollOnce().catch(() => {}); }, pollMs) : null;
  // Status also changes for pending writes and materialization; resend the latest
  // snapshot only when the session regains a peer or reconnects.
  let lastPeers = peerCount(session.status);
  let lastConnection = session.status?.connectionRevision;
  const offStatus = session.onStatus?.(status => {
    const peers = peerCount(status);
    const reconnected = peers > 0 && (lastPeers === 0 || status?.connectionRevision !== lastConnection);
    lastPeers = peers;
    lastConnection = status?.connectionRevision;
    if (reconnected && latest && !lifetime.aborted) void send(latest).catch(() => {});
  }) ?? (() => {});

  lifetime.addEventListener('abort', () => {
    if (timer !== null) clearInterval(timer);
    offStatus();
  }, { once: true });

  return Object.freeze({
    pollOnce,
    snapshot: () => latest,
    close() { stop.abort(); },
  });
}
