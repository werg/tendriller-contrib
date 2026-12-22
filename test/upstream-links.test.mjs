import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownAnchors, upstreamLinkShapeProblem, upstreamLinks } from '../distribution/upstream-links.mjs';

test('upstream links are parsed with their repository, ref, path and anchor', () => {
  const links = upstreamLinks([
    'See [gates](https://github.com/werg/tendriller/blob/HEAD/docs/BROWSER_API.md#web-push-notifications).',
    'And [tutorial](https://github.com/werg/tendriller/tree/HEAD/docs/tutorial/) or',
    '<https://github.com/werg/chronolog/blob/main/packages/authority/README.md>.',
    'Not [contrib](https://github.com/werg/tendriller-contrib/blob/main/README.md).',
  ].join('\n'));
  assert.deepEqual(links.map(({ repo, ref, path, anchor }) => ({ repo, ref, path, anchor })), [
    { repo: 'tendriller', ref: 'HEAD', path: 'docs/BROWSER_API.md', anchor: 'web-push-notifications' },
    { repo: 'tendriller', ref: 'HEAD', path: 'docs/tutorial', anchor: '' },
    { repo: 'chronolog', ref: 'main', path: 'packages/authority/README.md', anchor: '' },
  ]);
});

test('a link pinned to a feature branch is rejected before any checkout is consulted', () => {
  const [branch] = upstreamLinks('https://github.com/werg/chronolog/blob/codex/post-quantum-cutover/docs/POST_QUANTUM_CRYPTOGRAPHY.md');
  assert.match(upstreamLinkShapeProblem(branch) ?? '', /names ref codex; link HEAD or main/);
  const [stable] = upstreamLinks('https://github.com/werg/chronolog/blob/HEAD/docs/POST_QUANTUM_CRYPTOGRAPHY.md');
  assert.equal(upstreamLinkShapeProblem(stable), null);
});

test('heading anchors follow GitHub slugs, skip code fences and number duplicates', () => {
  const anchors = markdownAnchors([
    '# Sensors: extending an agent\'s eyes',
    '## Choose the right session path',
    '## Records and log routes (`@tendriller/core/authority`)',
    '```sh',
    '# not a heading',
    '```',
    '## Choose the right session path',
    '### Live hot-swapping & URL-addressable facets',
  ].join('\n'));
  assert.ok(anchors.has('sensors-extending-an-agents-eyes'));
  assert.ok(anchors.has('choose-the-right-session-path'));
  assert.ok(anchors.has('choose-the-right-session-path-1'));
  assert.ok(anchors.has('records-and-log-routes-tendrillercoreauthority'));
  assert.ok(anchors.has('live-hot-swapping--url-addressable-facets'));
  assert.ok(!anchors.has('not-a-heading'));
});

test('heading anchors cover indented ATX and Setext headings, but not indented code', () => {
  const anchors = markdownAnchors(['   ## Ready', '', 'Set up', '===', '', 'Two line', 'title', '---', '', '    ## Code sample', '', '- item', '---'].join('\n'));
  assert.ok(anchors.has('ready'));
  assert.ok(anchors.has('set-up'));
  assert.ok(anchors.has('two-line-title'));
  assert.ok(!anchors.has('code-sample'));
  assert.ok(!anchors.has('item'));
});

test('a code fence closes only on a matching fence at least as long', () => {
  const anchors = markdownAnchors(['````md', '```', '## Inside', '```', '````', '## Real', '~~~', '```', '## Tilde inside', '~~~ not a closer', '~~~'].join('\n'));
  assert.ok(anchors.has('real'));
  assert.ok(!anchors.has('inside'));
  assert.ok(!anchors.has('tilde-inside'));
});

test('heading anchors drop emphasis markup but keep underscores in code and inside words', () => {
  const anchors = markdownAnchors(['# _Ready_', '## __Bold__ and *more*', '## `snake_case` and snake_case'].join('\n'));
  assert.ok(anchors.has('ready'));
  assert.ok(anchors.has('bold-and-more'));
  assert.ok(anchors.has('snake_case-and-snake_case'));
});

test('a numbered duplicate never reuses an anchor another heading already has', () => {
  const anchors = [...markdownAnchors(['# Foo', '# Foo 1', '# Foo', '# Foo'].join('\n'))];
  assert.deepEqual(anchors, ['foo', 'foo-1', 'foo-2', 'foo-3']);
});

test('a thematic break, quote or list ends the text a Setext underline would turn into a heading', () => {
  const anchors = markdownAnchors(['Para', '***', '---', '', '> quoted', '---', '', 'Lead', '    indented continuation', '---'].join('\n'));
  assert.ok(!anchors.has('para'));
  assert.ok(!anchors.has('quoted'));
  assert.ok(anchors.has('lead-indented-continuation'));
});

test('heading anchors keep unpaired or escaped underscores and read CRLF line endings', () => {
  const anchors = markdownAnchors('# _id\r\n\r\n# foo_\r\n\r\n# \\_private\\_ name\r\n\r\n## Ready\r\n\r\n```\r\n# Not a heading\r\n```\r\n\r\nSetext\r\n---\r\n');
  for (const anchor of ['_id', 'foo_', '_private_-name', 'ready', 'setext']) assert.ok(anchors.has(anchor), anchor);
  assert.equal(anchors.has('not-a-heading'), false);
});
