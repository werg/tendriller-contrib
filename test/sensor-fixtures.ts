// Deterministic browser fixtures for the page-owned sensor examples.
// These model the public runtime ports; hardware qualification is separate.
import type { CapabilityReport } from '@tendriller/core/contract';

export const gesture = Object.freeze({ isTrusted: true });

/**
 * A test double for a platform or SDK object. It has only the members the code under test uses,
 * so it is given that object's type here rather than implementing all of it.
 */
export const standIn = <T>(double: unknown): T => double as T;

export const tick = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

export interface Deferred<T = void> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

export function deferred<T = void>(): Deferred<T> {
  let resolve: Deferred<T>['resolve'] = () => {};
  let reject: Deferred<T>['reject'] = () => {};
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

export interface SensorSpec {
  kind: string;
  label?: string;
  state?: string;
  stop: () => unknown;
}

export interface SensorRecord extends SensorSpec {
  state: string;
  stopped: boolean;
  owner: AbortController;
  done?: PromiseLike<unknown>;
  error?: unknown;
  handle?: { unregister(): void };
}

export interface RuntimeFixtureReport {
  capabilities: Record<string, unknown>;
  [fact: string]: unknown;
}

export function runtimeFixture(report: RuntimeFixtureReport = { capabilities: {} }) {
  const resources = new Set<SensorRecord>();
  const calls: string[][] = [];
  const runtime = {
    calls,
    resources,
    /** A report with the fixture's facts for the asked keys. */
    async capabilities(filter: string[]): Promise<Pick<CapabilityReport, 'capabilities'>> {
      calls.push([...filter]);
      return standIn<Pick<CapabilityReport, 'capabilities'>>({
        ...report,
        capabilities: Object.fromEntries(filter.filter(key => report.capabilities[key]).map(key => [key, report.capabilities[key]])),
      });
    },
    sensors: {
      register(spec: SensorSpec) {
        const owner = new AbortController();
        const record: SensorRecord = { ...spec, state: spec.state ?? 'pending', owner, stopped: false };
        resources.add(record);
        const finish = (): void => { resources.delete(record); };
        const handle = {
          signal: owner.signal,
          setState(state: string): void { if (!owner.signal.aborted) record.state = state; },
          unregister(): void {
            if (record.stopped) return;
            record.stopped = true;
            owner.abort(new DOMException('Stopped', 'AbortError'));
            record.state = 'stopping';
            try {
              const result = spec.stop();
              if (isThenable(result)) record.done = result.then(finish, error => { record.state = 'failed'; record.error = error; });
              else finish();
            } catch (error) { record.state = 'failed'; record.error = error; }
          },
        };
        record.handle = handle;
        return handle;
      },
      stopAll(): number {
        const pending = [...resources].filter(value => !value.stopped);
        for (const record of pending) record.handle?.unregister();
        return pending.length;
      },
      status(): { active: string[]; pending: string[] } {
        return {
          active: [...new Set([...resources].filter(value => value.state === 'active').map(value => value.kind))],
          pending: [...new Set([...resources].filter(value => value.state === 'pending').map(value => value.kind))],
        };
      },
    },
  };
  return runtime;
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as { then?: unknown } | null | undefined)?.then === 'function';

export interface PageFixtureDocument extends Document {
  hide(): void;
}

export function pageFixture(): PageFixtureDocument {
  const document = new EventTarget() as PageFixtureDocument & { visibilityState: DocumentVisibilityState };
  document.visibilityState = 'visible';
  document.hide = () => {
    document.visibilityState = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
  };
  return document;
}

export interface TrackFixture extends EventTarget {
  readyState: string;
  stops: number;
  stop(): void;
}

export function trackFixture(): TrackFixture {
  const track = new EventTarget() as TrackFixture;
  track.readyState = 'live';
  track.stops = 0;
  track.stop = () => { track.stops++; track.readyState = 'ended'; };
  return track;
}
