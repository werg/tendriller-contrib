import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  CANONICAL_GROUPS,
  extractMarkdownAnchors,
  parseCookbook,
  readCookbooks,
  scanBannedTerms,
  validateLocalLinks,
  validateSourcesFormat,
} from '../distribution/catalog.ts';
import { checkIntentSession } from '../templates/inventory/ui-state.ts';

test('parseCookbook enforces the 6 canonical cookbook groups', () => {
  assert.equal(CANONICAL_GROUPS.length, 6);
  assert.throws(() => parseCookbook(`---
id: "demo"
title: "Demo"
summary: "Summary"
group: "Ad-hoc group"
---
Body text`), /group must be one of/);

  const parsed = parseCookbook(`---
id: "demo"
title: "Demo"
summary: "Summary"
group: "Build and evolve"
---
Body text`);
  assert.equal(parsed.metadata.group, 'Build and evolve');
});

test('readCookbooks rejects prose-only evidence: exercised unless verifiedBy is declared', t => {
  const root = mkdtempSync(join(tmpdir(), 'cookbook-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'cookbooks', 'prose-only');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'COOKBOOK.md'), `---
id: "prose-only"
title: "Prose only"
summary: "No checks or snippets"
group: "Data and state"
evidence: "exercised"
---
Body`);
  assert.throws(() => readCookbooks(root), /evidence "exercised" requires runnable/);

  writeFileSync(join(dir, 'COOKBOOK.md'), `---
id: "prose-only"
title: "Prose only"
summary: "Explicitly verified"
group: "Data and state"
evidence: "exercised"
verifiedBy: "tendriller:scripts/test/example.test.mjs"
---
Body`);
  assert.equal(readCookbooks(root).length, 1);
});

test('validateLocalLinks catches missing Markdown #anchors and ignores code fences', t => {
  const root = mkdtempSync(join(tmpdir(), 'cookbook-anchors-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'target.md');
  const source = join(root, 'source.md');
  writeFileSync(target, `# Target Guide\n\n## Real Section\n\n\`\`\`md\n## Ignored In Fence\n\`\`\`\n`);
  writeFileSync(source, `[ok](target.md#real-section)\n[bad](target.md#ignored-in-fence)\n[self-bad](#nope)\n`);
  const anchors = extractMarkdownAnchors('# Heading One\n## `Code` & Title\n');
  assert.ok(anchors.has('heading-one'));
  assert.ok(anchors.has('code--title'));
  const errors = validateLocalLinks(root, [source, target]);
  assert.equal(errors.length, 2);
  assert.ok(errors.some(e => e.includes('missing anchor #ignored-in-fence')));
  assert.ok(errors.some(e => e.includes('missing local anchor #nope')));
});

test('validateSourcesFormat and scanBannedTerms catch malformed sources and legacy terms', t => {
  const root = mkdtempSync(join(tmpdir(), 'cookbook-hygiene-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const doc = join(root, 'doc.md');
  writeFileSync(doc, 'Line 1 ok\nLine 2 mentions crypto@5 and ctx.observe\nLine 3 calls ai.image(x) via /_tendril/ai/image (PageAiImageInput)\n');
  const termErrors = scanBannedTerms(root, [doc]);
  assert.equal(termErrors.length, 5);
  const srcErrors = validateSourcesFormat(root, [{
    id: 'demo',
    title: 'Demo',
    summary: 'Demo',
    group: 'Data and state',
    path: 'cookbooks/demo/COOKBOOK.md',
    body: 'Body',
    runnable: false,
    snippets: [],
    sources: ['unknown:foo.mjs', 'tendriller-contrib:missing.md', 'tendriller:docs/OK.md'],
  }]);
  assert.equal(srcErrors.length, 2);
  assert.ok(srcErrors.some(e => e.includes('invalid source "unknown:foo.mjs"')));
  assert.ok(srcErrors.some(e => e.includes('missing local source tendriller-contrib:missing.md')));
});

test('inventory checkIntentSession accepts 64-hex principal ID and full ML-DSA-65 publicKey', () => {
  const principal = 'a'.repeat(64);
  const fullKey = 'b'.repeat(3904);
  const session = { applicationId: 'app-1', id: principal, identity: { id: principal, principalId: principal, publicKey: fullKey } };
  const pendingPrincipal = { operationId: 'op-1', command: 'transfer', input: {}, reference: { applicationId: 'app-1', author: principal } };
  const pendingFullKey = { operationId: 'op-2', command: 'transfer', input: {}, reference: { applicationId: 'app-1', author: fullKey } };
  const pendingOther = { operationId: 'op-3', command: 'transfer', input: {}, reference: { applicationId: 'app-1', author: 'c'.repeat(64) } };
  assert.equal(checkIntentSession(session, pendingPrincipal), pendingPrincipal);
  assert.equal(checkIntentSession(session, pendingFullKey), pendingFullKey);
  assert.throws(() => checkIntentSession(session, pendingOther), /another application or signer/);
});
