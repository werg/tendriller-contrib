import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiagnosticForwarder, redactDiagnosticText } from '../snippets/page-diagnostics.mjs';
import { standIn } from '../../../test/sensor-fixtures.mjs';

test('diagnostic forwarder redacts secrets, buffers offline errors, flushes on connect, and enforces rate limits', () => {
  /** @type {{ topic: string, payload: unknown }[]} */
  const sent = [];
  let peers = 0;
  const session = {
    signals: /** @type {Pick<import('@tendriller/core/signals').Signals, 'send'>} */ (standIn({ async send(/** @type {string} */ topic, /** @type {unknown} */ payload) { sent.push({ topic, payload }); } })),
    get status() { return { connectedPeers: peers }; },
  };

  const diag = createDiagnosticForwarder({ session, maxBuffered: 5, maxPerMinute: 2 });
  const boot = diag.record({
    id: 'e1',
    message: 'Failed https://app.test/?token=secret123 Bearer jwt.abc.def',
    context: 'boot',
  }, 1_000);

  assert.doesNotMatch(boot.message, /secret123|jwt\.abc\.def/);
  assert.match(boot.message, /token=\[redacted\]/);
  assert.match(boot.message, /Bearer \[redacted\]/);
  assert.equal(sent.length, 0);

  // Connect and flush buffered boot error.
  peers = 1;
  assert.equal(diag.flush(2_000), 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].topic, 'dev/telemetry');

  // Second error sends; third within same minute is rate-limited.
  diag.record({ id: 'e2', message: 'Second error' }, 2_500);
  diag.record({ id: 'e3', message: 'Rate limited' }, 2_600);
  assert.equal(sent.length, 2);
  assert.equal(diag.list().length, 3);
  assert.equal(redactDiagnosticText('ok'), 'ok');
});

test('redaction covers prefixed secret parameters, fragments, JSON fields, URL credentials and page keys', () => {
  /** @type {[text: string, secret: string, expected: RegExp][]} */
  const cases = [
    ['GET https://api.test/cb?access_token=tok1&state=ok', 'tok1', /access_token=\[redacted\]&state=ok/],
    ['redirect https://app.test/#id_token=tok2&scope=openid', 'tok2', /#id_token=\[redacted\]&scope=openid/],
    ['fetch https://api.test/v1?api_key=tok3', 'tok3', /api_key=\[redacted\]/],
    ['body {"client_secret":"tok4","ok":true}', 'tok4', /"client_secret":"\[redacted\]","ok":true/],
    ['retry https://user:tok5@registry.test/pkg', 'tok5', /https:\/\/user:\[redacted\]@registry\.test/],
    ['header Authorization: Basic dG9rNjp4', 'dG9rNjp4', /Authorization: Basic \[redacted\]/],
    ['header Authorization: Digest username="alice", nonce="tok7", response="tok8"', 'tok8', /Authorization: Digest \[redacted\]$/],
    ['header Authorization: Digest username="alice", nonce="tok7", response="tok8"', 'tok7', /Authorization: Digest \[redacted\]$/],
    ['header Authorization: Custom tok9', 'tok9', /Authorization: Custom \[redacted\]$/],
    ['header Authorization: tok10', 'tok10', /Authorization: \[redacted\]$/],
    ["headers {Authorization='Token tok11', Accept='*'}", 'tok11', /Authorization='Token \[redacted\]', Accept='\*'/],
    ["headers {Authorization='Basic tok12', Proxy-Authorization='Basic tok13'}", 'tok12', /Authorization='Basic \[redacted\]', Proxy-Authorization='Basic \[redacted\]'}/],
    ["headers {Authorization='Basic tok12', Proxy-Authorization='Basic tok13'}", 'tok13', /Proxy-Authorization='Basic \[redacted\]'}/],
    ['header Authorization: "Digest nonce=\'tok14\'", Accept: "*"', 'tok14', /Authorization: "Digest \[redacted\]", Accept: "\*"/],
    ['header Authorization: "Basic tok15', 'tok15', /Authorization: "Basic \[redacted\]$/],
    ['at https://p.example/s/abcdefghijklmnopqrstuvwxyz/app.mjs:12:4', 'abcdefghijklmnopqrstuvwxyz', /\/s\/\[redacted\]\/app\.mjs:12:4/],
  ];
  for (const [text, secret, expected] of cases) {
    const redacted = redactDiagnosticText(text);
    assert.ok(!redacted.includes(secret), `${text} kept ${secret}`);
    assert.match(redacted, expected);
  }
  // Ordinary parameters, prose, and diagnostic JSON error fields stay readable.
  assert.equal(redactDiagnosticText('Basic setup failed at /list?page=2&sort=asc&author=alice&design=dark'), 'Basic setup failed at /list?page=2&sort=asc&author=alice&design=dark');
  const diagJson = '{"error":{"code":"not_found","statusCode":"404","author":"alice","signal":"SIGTERM","design":"dark"}}';
  assert.equal(redactDiagnosticText(diagJson), diagJson);
  // A recorded entry's context is redacted too, before it is buffered or signalled.
  const entry = createDiagnosticForwarder().record({ id: 'c1', message: 'x', context: 'https://p.example/s/abcdefghijklmnopqrstuvwxyz/' }, 1);
  assert.equal(entry.context, 'https://p.example/s/[redacted]/');
});

test('redaction stays linear on long hostile input', () => {
  for (const text of ['a.'.repeat(100_000), '?' + 'a'.repeat(200_000), '"' + 'token'.repeat(40_000)]) {
    const started = performance.now();
    redactDiagnosticText(text);
    assert.ok(performance.now() - started < 1_000, 'redaction must not backtrack quadratically');
  }
});
