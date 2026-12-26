// Editable page policy: degrees, metres, and epoch milliseconds throughout.
import type { RegisteredSensorHandle } from '@tendriller/core/contract';
import type { Signals } from '@tendriller/core/signals';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type AccurateFix = Coordinates & {
  accuracyM: number;
};

export type Fix = AccurateFix & {
  sampledAtMs: number;
};

/** A GeolocationPosition, as far as it is read. */
export interface Position {
  timestamp: number;
  coords: Coordinates & { accuracy: number };
}

export interface LocationState {
  state: string;
  sharing: boolean;
  sampledAtMs?: number;
  expiresAtMs?: number;
}

export function admitFix(
  position: Position | null | undefined,
  { now = Date.now(), maxAgeMs = 10_000, maxAccuracyM = 50 }: { now?: number; maxAgeMs?: number; maxAccuracyM?: number } = {},
): Fix | null {
  const coords = position?.coords, sampledAtMs = position?.timestamp;
  if (!coords || sampledAtMs === undefined || !Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90
    || !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180
    || !Number.isFinite(coords.accuracy) || coords.accuracy < 0 || coords.accuracy > maxAccuracyM
    || !Number.isFinite(sampledAtMs) || sampledAtMs > now + 1000 || now - sampledAtMs > maxAgeMs) return null;
  return { latitude: coords.latitude, longitude: coords.longitude, accuracyM: coords.accuracy, sampledAtMs };
}

export function distanceMetres(a: Coordinates, b: Coordinates): number {
  for (const value of [a, b]) {
    if (!value || !Number.isFinite(value.latitude) || Math.abs(value.latitude) > 90 || !Number.isFinite(value.longitude) || Math.abs(value.longitude) > 180) {
      throw TypeError('Invalid coordinates');
    }
  }
  const radians = (value: number): number => value * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude), dLon = radians(b.longitude - a.longitude);
  const square = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, square))));
}

export function createArrivalTracker(target: Coordinates, { innerM = 30, outerM = 70 }: { innerM?: number; outerM?: number } = {}) {
  if (!Number.isFinite(target?.latitude) || Math.abs(target.latitude) > 90
    || !Number.isFinite(target.longitude) || Math.abs(target.longitude) > 180
    || !(innerM > 0 && outerM > innerM && Number.isFinite(outerM))) throw new TypeError('Invalid destination or hysteresis');
  let arrived = false;
  return {
    update(fix: AccurateFix | null): { arrived: boolean; distanceM: number; accuracyM: number } {
      if (!fix || !Number.isFinite(fix.accuracyM) || fix.accuracyM < 0) throw TypeError('Invalid accuracy');
      const distanceM = distanceMetres(fix, target);
      // Require the complete accuracy circle inside; require it outside to leave.
      if (!arrived && distanceM + fix.accuracyM <= innerM) arrived = true;
      else if (arrived && distanceM - fix.accuracyM >= outerM) arrived = false;
      return { arrived, distanceM, accuracyM: fix.accuracyM };
    },
    reset(): void { arrived = false; },
  };
}

export interface CreateLocationControllerOptions {
  tendril: { sensors: Pick<Window['tendril']['sensors'], 'register'> };
  geolocation?: Pick<Geolocation, 'watchPosition' | 'getCurrentPosition' | 'clearWatch'>;
  document?: Document;
  now?: () => number;
  onFix?: (fix: Fix) => void;
  onState?: (state: LocationState) => void;
  maxAgeMs?: number;
  maxAccuracyM?: number;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

interface LocationRun {
  watchId: number | null;
  timer: unknown;
  handle?: RegisteredSensorHandle;
  lastSampledAt: number;
}

export function createLocationController({
  tendril,
  geolocation = globalThis.navigator?.geolocation,
  document = globalThis.document,
  now = Date.now,
  onFix = () => {},
  onState = () => {},
  maxAgeMs = 10_000,
  maxAccuracyM = 50,
  schedule = setTimeout,
  cancel = clearTimeout as (timer: unknown) => void,
}: CreateLocationControllerOptions) {
  if (!(maxAgeMs > 0 && maxAgeMs <= 300_000 && maxAccuracyM > 0 && Number.isFinite(maxAccuracyM))) throw new RangeError('Invalid fix limits');
  let current: LocationRun | null = null;
  let snapshotTimer: unknown = null;
  let disposed = false, generation = 0;
  function stop(): void {
    const hadSnapshot = snapshotTimer !== null;
    generation++;
    cancel(snapshotTimer);
    snapshotTimer = null;
    if (current) current.handle?.unregister(); // A phase label alone never performs cleanup.
    else if (hadSnapshot) onState({ state: 'stopped', sharing: false }); // Completed one-shot, not an idle/new controller.
  }
  function hidden(): void { if (document?.visibilityState !== 'visible' || document?.hidden) stop(); }
  document?.addEventListener('visibilitychange', hidden);
  return {
    start(event: { isTrusted: boolean }, { watch = true }: { watch?: boolean } = {}): AbortSignal {
      if (event?.isTrusted !== true) throw new Error('Choose Start location on this device');
      if (disposed || !geolocation || document?.visibilityState !== 'visible') throw new Error('Location unavailable. Use a manual checkpoint.');
      stop();
      const version = generation;
      const run: LocationRun = { watchId: null, timer: null, lastSampledAt: -Infinity };
      current = run;
      const handle = run.handle = tendril.sensors.register({
        kind: 'location',
        label: watch ? 'Route location sharing' : 'One location fix',
        state: 'pending',
        stop() {
          cancel(run.timer);
          run.timer = null;
          if (run.watchId !== null) { geolocation.clearWatch(run.watchId); run.watchId = null; }
          if (current === run) { current = null; generation++; onState({ state: 'stopped', sharing: false }); }
        },
      });
      const success = (position: Position): void => {
        if (handle.signal.aborted || current !== run) return;
        handle.setState('active');
        const fix = admitFix(position, { now: now(), maxAgeMs, maxAccuracyM });
        if (!fix) {
          if (!watch) { current = null; handle.unregister(); }
          onState({ state: 'uncertain', sharing: false });
          return;
        }
        if (fix.sampledAtMs <= run.lastSampledAt) return;
        run.lastSampledAt = fix.sampledAtMs;
        cancel(run.timer);
        if (!watch) { current = null; handle.unregister(); }
        onFix(fix);
        if (generation !== version || watch && handle.signal.aborted) return;
        onState({ state: 'fresh', sharing: watch, sampledAtMs: fix.sampledAtMs, expiresAtMs: fix.sampledAtMs + maxAgeMs });
        const timer = schedule(() => {
          if (generation === version && (!watch || current === run && !handle.signal.aborted)) onState({ state: 'stale', sharing: false });
        }, Math.max(0, fix.sampledAtMs + maxAgeMs - now()) + 1);
        if (watch) run.timer = timer; else snapshotTimer = timer;
      };
      const failure = (error: unknown): void => {
        if (handle.signal.aborted || current !== run) return;
        handle.unregister();
        onState({ state: (error as { code?: number } | null | undefined)?.code === 1 ? 'denied' : 'unavailable', sharing: false });
      };
      onState({ state: 'pending', sharing: false });
      try {
        const options = { enableHighAccuracy: false, maximumAge: 0, timeout: 10_000 };
        if (watch) {
          const watchId = geolocation.watchPosition(success, failure, options);
          if (handle.signal.aborted) geolocation.clearWatch(watchId); else run.watchId = watchId;
        } else geolocation.getCurrentPosition(success, failure, options);
      } catch (error) { failure(error); }
      return handle.signal;
    },
    stop,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stop();
      document?.removeEventListener('visibilitychange', hidden);
    },
  };
}

// At most one send and one replaceable pending sample. No timer callback queues
// an unbounded promise chain. Latest-mode subscription is a receiver policy only.
export function createFixPublisher(
  session: { signals: Pick<Signals, 'send'> },
  {
    streamId,
    intervalMs = 1000,
    now = Date.now,
    onError = () => {},
    schedule = setTimeout,
    cancel = clearTimeout as (timer: unknown) => void,
  }: {
    streamId?: string;
    intervalMs?: number;
    now?: () => number;
    onError?: (error: unknown) => void;
    schedule?: (run: () => void, ms: number) => unknown;
    cancel?: (timer: unknown) => void;
  } = {},
) {
  if (typeof streamId !== 'string' || !streamId || streamId.length > 128 || !(intervalMs >= 100 && intervalMs <= 60_000)) {
    throw new TypeError('Invalid stream or cadence');
  }
  const owner = new AbortController(), stream = { streamId };
  let latest: Fix | null = null;
  let timer: unknown = null;
  let sending = false, nextAt = 0;
  async function flush(): Promise<void> {
    timer = null;
    if (sending || !latest || owner.signal.aborted) return;
    const fix = latest;
    latest = null;
    sending = true;
    nextAt = now() + intervalMs;
    try {
      const age = now() - fix.sampledAtMs;
      if (Number.isFinite(age) && age >= -1000 && age <= 10_000) {
        await session.signals.send('location/fix', fix, { ttlMs: 5000, stream, signal: owner.signal });
      }
    } catch (error) { if (!owner.signal.aborted) onError(error); }
    finally { sending = false; queue(); }
  }
  function queue(): void {
    if (!owner.signal.aborted && latest && !sending && timer === null) {
      timer = schedule(() => { void flush(); }, Math.max(0, nextAt - now()));
    }
  }
  return {
    offer(fix: Fix): void { if (!owner.signal.aborted) { latest = { ...fix }; queue(); } },
    stop(): void { if (owner.signal.aborted) return; owner.abort(); latest = null; cancel(timer); timer = null; },
  };
}
