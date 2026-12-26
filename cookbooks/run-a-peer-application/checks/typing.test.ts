import test from 'node:test';
import assert from 'node:assert/strict';
import { createTypingState, observeTyping } from './shared/typing.ts';
import type { TypingEvent, TypingSnapshot } from './shared/typing.ts';

const event = (authorId: string, expiresAtMs: number, typing = true, sessionId = 'session'): TypingEvent => ({
  topic: 'typing', authorId, sessionId, payload: { typing }, expiresAtMs,
});

test('typing senders expire independently and false clears only its sender', () => {
  const state = createTypingState();
  state.update(event('alice', 2100), 100);
  state.update(event('bob', 900), 100);
  assert.deepEqual(state.snapshot(100), { count: 2, expiresAtMs: 900 });
  assert.deepEqual(state.snapshot(900), { count: 1, expiresAtMs: 2100 });
  state.update(event('bob', 2400), 1000);
  state.update(event('alice', 2500, false), 1100);
  assert.deepEqual(state.snapshot(1100), { count: 1, expiresAtMs: 2400 });
});

test('independent sessions do not clear each other and long lifetimes stay bounded', () => {
  const state = createTypingState();
  state.update(event('alice', 9000, true, 'laptop'), 100);
  state.update(event('alice', 9000, true, 'phone'), 200);
  state.update(event('alice', 9000, false, 'laptop'), 300);
  assert.deepEqual(state.snapshot(300), { count: 1, expiresAtMs: 2700 });
  assert.deepEqual(state.snapshot(2700), { count: 0, expiresAtMs: null });
});

test('the visible set is bounded and an update refreshes eviction priority', () => {
  const state = createTypingState({ maxPeers: 2 });
  state.update(event('alice', 2000), 100);
  state.update(event('bob', 2100), 100);
  state.update(event('alice', 2200), 200);
  state.update(event('charlie', 2300), 300);
  assert.deepEqual(state.snapshot(300), { count: 2, expiresAtMs: 2200 });
});

test('live subscription explicitly coalesces typing and clears its timer/view on failure', async () => {
  const snapshots: TypingSnapshot[] = [];
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let timerId = 0;
  let requested: { topics?: string[]; mode?: string; signal?: AbortSignal } = {};
  const signals = {
    async *subscribe(options: NonNullable<typeof requested>) {
      requested = options;
      yield event('alice', 1100);
      yield event('bob', 600);
      throw new Error('SIGNAL_SUBSCRIPTION_OVERFLOW');
    },
  };
  await assert.rejects(observeTyping(signals, {
    now: () => 100,
    onChange: snapshot => snapshots.push(snapshot),
    schedule: (callback, delay) => { timers.set(++timerId, { callback, delay }); return timerId; },
    cancel: id => timers.delete(id as number),
  }), /OVERFLOW/);
  assert.equal(requested.mode, 'latest');
  assert.deepEqual(requested.topics, ['typing']);
  assert.deepEqual(snapshots, [
    { count: 1, expiresAtMs: 1100 }, { count: 2, expiresAtMs: 600 }, { count: 0, expiresAtMs: null },
  ]);
  assert.equal(timers.size, 0);
});

test('expiry updates the view without new traffic and an aborted stream cannot repaint', async () => {
  const controller = new AbortController();
  const snapshots: TypingSnapshot[] = [];
  let timer: () => void = () => { assert.fail('No expiry was scheduled.'); };
  let resume: (value?: unknown) => void = () => { assert.fail('The stream is not waiting.'); };
  let clock = 100;
  const signals = {
    async *subscribe() {
      yield event('alice', 600);
      await new Promise(resolve => { resume = resolve; });
      yield event('bob', 2000);
    },
  };
  const running = observeTyping(signals, {
    signal: controller.signal,
    now: () => clock,
    onChange: snapshot => snapshots.push(snapshot),
    schedule: callback => { timer = callback; return 1; },
    cancel: () => {},
  });
  await new Promise(resolve => setImmediate(resolve));
  clock = 600;
  timer();
  assert.deepEqual(snapshots.at(-1), { count: 0, expiresAtMs: null });
  controller.abort();
  resume();
  await running;
  const count = snapshots.length;
  timer();
  assert.equal(snapshots.length, count);
  assert.equal(snapshots.some(snapshot => snapshot.expiresAtMs === 2000), false);
});
