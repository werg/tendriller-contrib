// Deterministic browser fixtures for the page-owned sensor examples.
// These model the public runtime ports; hardware qualification is separate.
export const gesture = Object.freeze({ isTrusted: true });
/**
 * A test double for a platform or SDK object. It has only the members the code under test uses,
 * so it is given that object's type here rather than implementing all of it.
 * @template T
 * @param {unknown} double
 * @returns {T}
 */
export const standIn = double => /** @type {T} */ (double);
export const tick = () => new Promise(resolve => setImmediate(resolve));
/** @returns {{ promise: Promise<any>, resolve: (value?: any) => void, reject: (reason?: any) => void }} */
export function deferred() {
  /** @type {ReturnType<typeof deferred>['resolve']} */
  let resolve = () => {};
  /** @type {ReturnType<typeof deferred>['reject']} */
  let reject = () => {};
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
/**
 * @typedef {{ kind: string, label?: string, state?: string, stop: () => unknown }} SensorSpec
 * @typedef {SensorSpec & { state: string, stopped: boolean, owner: AbortController, done?: PromiseLike<unknown>,
 *     error?: unknown, handle?: { unregister(): void } }} SensorRecord
 * @typedef {Pick<import('@tendriller/core/contract').CapabilityReport, 'capabilities'>} Report
 * @param {{ capabilities: Record<string, unknown>, [fact: string]: unknown }} [report]
 */
export function runtimeFixture(report = { capabilities: {} }) {
  /** @type {Set<SensorRecord>} */
  const resources = new Set();
  /** @type {string[][]} */
  const calls = [];
  const runtime = {
    calls, resources,
    /** @returns {Promise<Report>} a report with the fixture's facts for the asked keys */
    async capabilities(/** @type {string[]} */ filter) { calls.push([...filter]); return standIn({ ...report, capabilities: Object.fromEntries(filter.filter(key => report.capabilities[key]).map(key => [key, report.capabilities[key]])) }); },
    sensors: {
      register(/** @type {SensorSpec} */ spec) {
        const owner = new AbortController();
        /** @type {SensorRecord} */
        const record = { ...spec, state: spec.state ?? 'pending', owner, stopped: false };
        resources.add(record);
        const finish = () => resources.delete(record);
        const handle = {
          signal: owner.signal,
          setState(/** @type {string} */ state) { if (!owner.signal.aborted) record.state = state; },
          unregister() {
            if (record.stopped) return;
            record.stopped = true; owner.abort(new DOMException('Stopped', 'AbortError'));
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
      stopAll() { const pending = [...resources].filter(value => !value.stopped); for (const record of pending) record.handle?.unregister(); return pending.length; },
      status() {
        return { active: [...new Set([...resources].filter(value => value.state === 'active').map(value => value.kind))],
          pending: [...new Set([...resources].filter(value => value.state === 'pending').map(value => value.kind))] };
      },
    },
  };
  return runtime;
}
/** @param {unknown} value
 * @returns {value is PromiseLike<unknown>} */
const isThenable = value => typeof (/** @type {{ then?: unknown } | null | undefined} */ (value))?.then === 'function';
export function pageFixture() {
  const document = /** @type {any} */ (new EventTarget());
  document.visibilityState = 'visible';
  document.hide = () => { document.visibilityState = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); };
  return document;
}
export function trackFixture() {
  const track = /** @type {any} */ (new EventTarget()); track.readyState = 'live'; track.stops = 0;
  track.stop = () => { track.stops++; track.readyState = 'ended'; };
  return track;
}
