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
  assert.match(upstreamLinkShapeProblem(branch), /names ref codex; link HEAD or main/);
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
