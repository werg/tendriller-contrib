// Native private-API data feed poller over authenticated live signals.
// Keeps API keys/local access on the native host, pauses polling while the
// session reaches no peer, skips unchanged payloads, and writes zero durable records.
//
// `session.status.connectedPeers` counts the peers the session reaches; a page-log
// session counts the page's log service, which relays signals, as its one peer.
// It says the feed can be delivered, not that a browser is watching. Pass
// `watched` to pause on your own viewer-presence signal as well.
import type { SignalPayload, Signals } from '@tendriller/core/signals';

export interface FeedStatus {
  connectedPeers?: number;
  connectionRevision?: number;
}

export interface FeedSession {
  signals: Pick<Signals, 'send'>;
  status?: FeedStatus;
  onStatus?: (listener: (status: FeedStatus) => void) => () => void;
}

export type FeedSnapshot = {
  feed: string;
  revision: number;
  fetchedAtMs: number;
  data: SignalPayload;
};

export interface CreatePrivateApiFeedOptions {
  name?: string;
  fetchData?: (options: { signal: AbortSignal }) => SignalPayload | Promise<SignalPayload>;
  pollMs?: number;
  ttlMs?: number;
  watched?: () => boolean;
  signal?: AbortSignal;
}

export function createPrivateApiFeed(
  session: FeedSession,
  {
    name,
    fetchData,
    pollMs = 5_000,
    ttlMs = 30_000,
    watched = () => true,
    signal,
  }: CreatePrivateApiFeedOptions = {},
) {
  if (!session?.signals || typeof fetchData !== 'function' || !name) {
    throw new TypeError('createPrivateApiFeed requires session, name, and fetchData');
  }
  const stop = new AbortController();
  const lifetime = signal ? AbortSignal.any([stop.signal, signal]) : stop.signal;
  let lastSerialized: string | null = null;
  let revision = 0;
  let latest: FeedSnapshot | null = null;
  let inFlight: Promise<FeedSnapshot | null> | null = null;

  const peerCount = (status: FeedStatus | undefined): number => Number(status?.connectedPeers ?? 0);
  const deliverable = (): boolean => peerCount(session.status) > 0;
  const send = (snapshot: FeedSnapshot) => session.signals.send(`feed/${name}`, snapshot, { ttlMs, signal: lifetime });

  const poll = async (force: boolean): Promise<FeedSnapshot | null> => {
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
  const pollOnce = ({ force = false }: { force?: boolean } = {}): Promise<FeedSnapshot | null> => {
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
    snapshot: (): FeedSnapshot | null => latest,
    close(): void { stop.abort(); },
  });
}
