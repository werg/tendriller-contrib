import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCloudHandle,
  validateHttpsBaseUrl,
  buildAttachmentPayload,
  createCloudAgentClient,
} from '../snippets/cloud-agent-client.ts';
import type { CloudAgentCapabilities, CloudAgentTriggerPolicy } from '../snippets/cloud-agent-client.ts';

test('validateCloudHandle accepts descriptive lowercase handles and rejects reserved placeholders', () => {
  assert.equal(validateCloudHandle('@Release-Pilot'), 'release-pilot');
  assert.equal(validateCloudHandle('ops_2'), 'ops_2');
  for (const reserved of ['agent', 'default', 'personal-agent', 'unnamed', 'admin', 'all']) {
    assert.throws(() => validateCloudHandle(reserved), /reserved/);
  }
  assert.throws(() => validateCloudHandle('1bad'), /2–32/);
  assert.throws(() => validateCloudHandle('a'), /2–32/);
});

test('validateHttpsBaseUrl blocks HTTP, loopback, RFC1918, link-local, and internal hosts', () => {
  assert.equal(validateHttpsBaseUrl(''), null);
  assert.equal(validateHttpsBaseUrl('https://api.together.xyz/v1/'), 'https://api.together.xyz/v1');
  assert.equal(validateHttpsBaseUrl('https://[2606:4700:4700::1111]/v1'), 'https://[2606:4700:4700::1111]/v1');
  for (const bad of [
    'http://api.openai.com/v1',
    'https://localhost:8080/v1',
    'https://0.0.0.1/v1',
    'https://127.0.0.1/v1',
    'https://10.0.0.1/v1',
    'https://100.64.0.1/v1',
    'https://172.16.0.5/v1',
    'https://192.168.1.10/v1',
    'https://169.254.169.254/latest',
    'https://[::]/v1',
    'https://[::1]/v1',
    'https://[fe80::1]/v1',
    'https://[fd00::1]/v1',
    'https://[::ffff:127.0.0.1]/v1',
    'https://[::ffff:169.254.169.254]/v1',
    'https://[::ffff:10.0.0.1]/v1',
    'https://[::ffff:192.168.1.1]/v1',
    'https://[::ffff:172.16.0.1]/v1',
    'https://service.internal/v1',
  ]) {
    assert.throws(() => validateHttpsBaseUrl(bad), /https:\/\/|private/);
  }
});

test('buildAttachmentPayload enforces least-privilege defaults and validates inputs', () => {
  const safe = buildAttachmentPayload({ pageId: 'abcdef234567' });
  assert.equal(safe.triggerPolicy, 'members');
  assert.equal(safe.capabilities.read, true);
  assert.equal(safe.capabilities.publish, false);
  assert.equal(safe.capabilities.createPages, false);

  const scoped = buildAttachmentPayload({
    pageId: 'abcdef234567',
    triggerPolicy: 'owner_only',
    capabilities: { write: false, os: false, publish: false, createPages: true },
  });
  assert.equal(scoped.triggerPolicy, 'owner_only');
  assert.equal(scoped.capabilities.write, false);
  assert.equal(scoped.capabilities.createPages, true);

  assert.throws(() => buildAttachmentPayload({ pageId: 'short' }), /12-character/);
  assert.throws(
    () => buildAttachmentPayload({ pageId: 'abcdef234567', triggerPolicy: 'everyone' as CloudAgentTriggerPolicy }),
    /triggerPolicy/,
  );
  assert.throws(
    () => buildAttachmentPayload({ pageId: 'abcdef234567', capabilities: { root: true } as Partial<CloudAgentCapabilities> }),
    /Unknown capability/,
  );
});

test('createCloudAgentClient degrades cleanly offline and on Paranoid mode', async () => {
  const offline = createCloudAgentClient({
    fetch: async () => { throw new Error('offline'); },
  });
  assert.deepEqual(await offline.list(), { available: false, reason: 'offline', agents: [] });

  const paranoid = createCloudAgentClient({
    fetch: async () => new Response(JSON.stringify({ available: false, reason: 'paranoid_mode', agents: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  });
  const res = await paranoid.list();
  assert.equal(res.available, false);
  assert.equal(res.reason, 'paranoid_mode');
  assert.deepEqual(res.agents, []);
});

test('createCloudAgentClient preserves requestId across pending reconciliation and surfaces request_conflict', async () => {
  const calls: Array<{ url: string; method: string; body: string | null }> = [];
  let pollCount = 0;
  const client = createCloudAgentClient({
    base: 'https://demo.tendriller.dev/',
    fetch: async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method || 'GET';
      const body = typeof init?.body === 'string' ? init.body : null;
      calls.push({ url, method, body });

      if (method === 'POST' && body?.includes('CONFLICT_PROMPT')) {
        return new Response(JSON.stringify({ error: { code: 'request_conflict', message: 'Different prompt for requestId.' } }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST') {
        return new Response(JSON.stringify({ error: { code: 'request_pending', message: 'In progress.' } }), {
          status: 409,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '4' },
        });
      }
      pollCount++;
      if (pollCount === 1) {
        return new Response(JSON.stringify({ error: { code: 'request_pending', message: 'Still running.' } }), {
          status: 409,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '4' },
        });
      }
      return new Response(JSON.stringify({
        ok: true,
        reply: 'Verified both tendrils.',
        modelId: '@cf/openai/gpt-oss-120b',
        toolCalls: [{ name: 'list_attached_tendrils' }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });

  const reqId = 'req-fixed-123';
  const first = await client.invoke({ handle: 'release-pilot', text: '@release-pilot Check status', requestId: reqId });
  assert.equal(first.status, 'pending');
  assert.equal(first.retryAfterSec, 4);
  assert.equal(calls[0]?.url, 'https://demo.tendriller.dev/_tendril/agents/cloud/release-pilot');

  const stillPending = await client.reconcile({ handle: 'release-pilot', requestId: reqId });
  assert.equal(stillPending.status, 'pending');

  const done = await client.reconcile({ handle: 'release-pilot', requestId: reqId });
  assert.equal(done.status, 'completed');
  assert.equal(done.result?.reply, 'Verified both tendrils.');

  await assert.rejects(
    client.invoke({ handle: 'release-pilot', text: 'CONFLICT_PROMPT', requestId: reqId }),
    { status: 409, code: 'request_conflict' },
  );
});
