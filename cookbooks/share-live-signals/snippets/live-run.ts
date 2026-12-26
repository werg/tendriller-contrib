// Page-owned example: one selected producer reports one active run. These
// functions use only the public Signals port, with no durable backend or log.
import type { Signals, SignalStream } from '@tendriller/core/signals';

export interface Progress {
  completed: number;
  total: number | null;
  expiresAtMs: number;
}

export interface Preview {
  text: string;
  expiresAtMs: number;
}

export interface LiveRunView {
  progress: Progress | null;
  preview: Preview | null;
  expiresAtMs: number | null;
}

export interface LiveRunSelection {
  runId: string;
  publisher: string;
  endpointId?: string;
  endpointIncarnation?: string;
}

export function createLiveRun({ runId, publisher, endpointId, endpointIncarnation }: LiveRunSelection) {
  if (typeof runId !== 'string' || !runId || typeof publisher !== 'string' || !publisher) {
    throw new TypeError('A run and its authorized publisher identity are required');
  }
  let progress: Progress | null = null;
  let preview: Preview | null = null;
  return {
    update(
      event: { authorId?: string; topic?: string; expiresAtMs: number; payload?: unknown; stream?: SignalStream },
      now: number,
    ): void {
      // The claimed shape of an untrusted payload; every field is checked below.
      const payload = event.payload as { runId?: unknown; completed: number; total: number | null; text?: unknown } | null | undefined;
      if (event.authorId !== publisher || event.stream?.streamId !== runId ||
          endpointId !== undefined && event.stream.endpointId !== endpointId ||
          endpointIncarnation !== undefined && event.stream.endpointIncarnation !== endpointIncarnation ||
          !payload || payload.runId !== runId ||
          !Number.isFinite(event.expiresAtMs) || event.expiresAtMs <= now) return;
      if (event.topic === 'progress' && Number.isSafeInteger(payload.completed) && payload.completed >= 0 &&
          (payload.total === null || Number.isSafeInteger(payload.total) && payload.total > 0 && payload.completed <= payload.total)) {
        progress = { completed: payload.completed, total: payload.total, expiresAtMs: event.expiresAtMs };
      } else if (event.topic === 'preview' && typeof payload.text === 'string' && payload.text.length <= 8192) {
        // Each preview is a complete replaceable value; a lost intermediate
        // message cannot produce a silently truncated concatenation.
        preview = { text: payload.text, expiresAtMs: event.expiresAtMs };
      }
    },
    snapshot(now: number): LiveRunView {
      if (progress && progress.expiresAtMs <= now) progress = null;
      if (preview && preview.expiresAtMs <= now) preview = null;
      return {
        progress: progress && { ...progress },
        preview: preview && { ...preview },
        expiresAtMs: progress || preview ? Math.min(progress?.expiresAtMs ?? Infinity, preview?.expiresAtMs ?? Infinity) : null,
      };
    },
    clear(): void { progress = preview = null; },
  };
}

export interface ObserveLiveRunOptions extends LiveRunSelection {
  onChange: (value: LiveRunView) => void;
  signal?: AbortSignal;
  now?: () => number;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

export async function observeLiveRun(
  signals: Pick<Signals, 'subscribe'>,
  {
    onChange,
    signal,
    now = Date.now,
    schedule = setTimeout,
    cancel = clearTimeout as (timer: unknown) => void,
    ...selection
  }: ObserveLiveRunOptions,
): Promise<void> {
  const run = createLiveRun(selection);
  let timer: unknown;
  let stopped = false;
  const paint = (): void => {
    cancel(timer);
    if (stopped || signal?.aborted) return;
    const value = run.snapshot(now());
    onChange(value);
    if (value.expiresAtMs !== null) timer = schedule(paint, Math.max(0, value.expiresAtMs - now()));
  };
  try {
    paint();
    // Select the signed stream before the channel coalesces pending values.
    // Filtering only payload.runId here lets another run suppress this run.
    for await (const event of signals.subscribe({
      topics: ['progress', 'preview'],
      mode: 'latest',
      streams: [{
        authorId: selection.publisher,
        streamId: selection.runId,
        ...(selection.endpointId === undefined ? {} : { endpointId: selection.endpointId }),
        ...(selection.endpointIncarnation === undefined ? {} : { endpointIncarnation: selection.endpointIncarnation }),
      }],
      signal,
    })) {
      if (signal?.aborted) break;
      if (typeof event.expiresAtMs !== 'number') continue;
      run.update({ ...event, expiresAtMs: event.expiresAtMs }, now());
      paint();
    }
  } finally {
    stopped = true;
    cancel(timer);
    run.clear();
    onChange(run.snapshot(now()));
  }
}

/** Harmless attention suggestions: the receiving device retains follow control. */
export async function observeAttention(
  signals: Pick<Signals, 'subscribe'>,
  {
    runId,
    publisher,
    allowedTargets,
    following,
    highlight,
    signal,
  }: {
    runId: string;
    publisher: string;
    allowedTargets: Set<string>;
    following: () => boolean;
    highlight: (targetId: string) => unknown;
    signal?: AbortSignal;
  },
): Promise<void> {
  for await (const event of signals.subscribe({
    topics: ['attention'],
    mode: 'all',
    streams: [{ authorId: publisher, streamId: runId }],
    signal,
  })) {
    if (signal?.aborted) break;
    const payload = event.payload as { runId?: unknown; targetId?: unknown } | null | undefined;
    if (event.authorId === publisher && event.stream?.streamId === runId && payload?.runId === runId &&
        typeof payload.targetId === 'string' && allowedTargets.has(payload.targetId) && following()) {
      highlight(payload.targetId);
    }
  }
}
