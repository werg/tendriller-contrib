// Page-owned live projection. The channel verifies identity, sequence and access;
// this model owns only the typing payload, UI expiry and a bounded visible set.

export interface TypingEvent {
  topic: string;
  authorId: string;
  sessionId: string;
  expiresAtMs: number;
  payload?: unknown;
}

export interface TypingSnapshot {
  count: number;
  expiresAtMs: number | null;
}

export interface TypingBounds {
  maxPeers?: number;
  maxTtlMs?: number;
}

export function createTypingState({ maxPeers = 64, maxTtlMs = 2500 }: TypingBounds = {}) {
  if (!Number.isSafeInteger(maxPeers) || maxPeers < 1 || !Number.isSafeInteger(maxTtlMs) || maxTtlMs < 1) {
    throw new Error('Typing bounds must be positive integers');
  }
  /** Expiry per sender session. */
  const peers = new Map<string, number>();
  const prune = (now: number): void => {
    for (const [key, expiry] of peers) if (expiry <= now) peers.delete(key);
  };
  return {
    update(event: TypingEvent, now: number): void {
      prune(now);
      const payload = event.payload as { typing?: unknown } | null | undefined;
      if (event.topic !== 'typing' || typeof payload?.typing !== 'boolean' ||
          typeof event.authorId !== 'string' || !event.authorId || typeof event.sessionId !== 'string' || !event.sessionId ||
          !Number.isFinite(event.expiresAtMs) || event.expiresAtMs <= now) return;
      const key = JSON.stringify([event.authorId, event.sessionId]);
      peers.delete(key);
      if (!payload.typing) return;
      if (peers.size >= maxPeers) peers.delete(peers.keys().next().value as string);
      peers.set(key, Math.min(event.expiresAtMs, now + maxTtlMs));
    },
    snapshot(now: number): TypingSnapshot {
      prune(now);
      return { count: peers.size, expiresAtMs: peers.size ? Math.min(...peers.values()) : null };
    },
    clear(): void { peers.clear(); },
  };
}

export interface TypingSignals {
  subscribe(options: { topics: string[]; mode: 'latest'; signal?: AbortSignal }): AsyncIterable<TypingEvent>;
}

export interface ObserveTypingOptions extends TypingBounds {
  onChange: (snapshot: TypingSnapshot) => void;
  signal?: AbortSignal;
  now?: () => number;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

export async function observeTyping(
  signals: TypingSignals,
  {
    onChange,
    signal,
    now = Date.now,
    schedule = setTimeout,
    cancel = clearTimeout as (timer: unknown) => void,
    ...bounds
  }: ObserveTypingOptions,
): Promise<void> {
  const state = createTypingState(bounds);
  let timer: unknown;
  let stopped = false;
  const paint = (): void => {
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
