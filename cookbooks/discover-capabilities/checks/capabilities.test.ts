import test from 'node:test';
import assert from 'node:assert/strict';
import { configureInputRoutes } from '../snippets/capability-routes.ts';
import type { Signals } from '@tendriller/core/signals';
import { runtimeFixture, standIn } from '../../../test/sensor-fixtures.ts';

test('task filter gates routes and leaves text/file usable without leaking the inventory', async () => {
  const runtime = runtimeFixture({
    device: 'private fingerprint',
    captured_at: 123,
    capabilities: {
      camera: { available: true, permission: 'denied', deviceLabel: 'secret' },
      microphone: { available: false, permission: 'unknown' },
      bluetooth: { available: true, permission: 'prompt' },
    },
  });
  const buttons = standIn<Record<'camera' | 'microphone', HTMLButtonElement>>({ camera: {}, microphone: {} });
  const fileInput = { hidden: true, disabled: true };
  const typedInput = { hidden: true, disabled: true };
  const summary = await configureInputRoutes(runtime, { buttons, fileInput, typedInput, status: standIn({}) });
  assert.deepEqual(runtime.calls, [['camera', 'microphone']]);
  assert.equal(buttons.camera.disabled, true);
  assert.equal(buttons.microphone.hidden, true);
  assert.deepEqual(fileInput, { hidden: false, disabled: false });
  assert.deepEqual(typedInput, fileInput);
  assert.deepEqual(summary, { camera: { available: true, permission: 'denied' }, microphone: { available: false, permission: 'unknown' } });
  assert.equal(JSON.stringify(summary).includes('private'), false);
});

test('probe failure preserves fallback completion', async () => {
  const fileInput = standIn<HTMLInputElement>({});
  const typedInput = standIn<HTMLInputElement>({});
  const buttons = standIn<Record<'camera', HTMLButtonElement>>({ camera: {} });
  const status = standIn<HTMLElement>({});
  await assert.rejects(configureInputRoutes({ capabilities: async () => { throw Error('closed'); } }, { buttons, fileInput, typedInput, status }), /closed/);
  assert.equal(buttons.camera.hidden, true);
  assert.equal(typedInput.disabled, false);
  assert.match(status.textContent ?? '', /Choose a file/);
});

test('general task summaries share only bounded permission/availability after explicit gesture', async () => {
  const { inspectInputs, shareInputChoices } = await import('../snippets/capabilities.ts');
  const runtime = runtimeFixture({ device: 'private', capabilities: { serial: { available: true, permission: 'prompt', active: true } } });
  const summary = await inspectInputs(runtime, ['serial']);
  const sends: { topic: string; payload: unknown; options: { stream: { streamId: string } } }[] = [];
  assert.equal(summary.capabilities.serial?.active, true);
  assert.deepEqual(summary.fallbacks, ['file', 'text']);
  const session = standIn<{ signals: Pick<Signals, 'send'> }>({
    signals: {
      async send(topic: string, payload: unknown, options: { stream: { streamId: string } }) {
        sends.push({ topic, payload, options });
      },
    },
  });
  await assert.rejects(shareInputChoices(session, summary, { isTrusted: false }, { streamId: 'task' }), /Share capabilities/);
  await shareInputChoices(session, summary, { isTrusted: true }, { streamId: 'task' });
  assert.deepEqual(sends[0]?.payload, { capabilities: { serial: { available: true, permission: 'prompt' } } });
  assert.equal(sends[0]?.options.stream.streamId, 'task');
});
