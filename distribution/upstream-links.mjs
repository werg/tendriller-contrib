// Links from the reading content into the upstream Tendriller and Chronolog
// repositories. check-checkpoints.mjs resolves each one at the pinned CI commit,
// so a renamed or removed upstream document fails the build instead of a reader.
const LINK = /https:\/\/github\.com\/werg\/(tendriller|chronolog)\/(blob|tree)\/([^\s)>"'`]+)/gu;
// HEAD and main follow the repository; any other ref (a feature branch) disappears when it merges.
const STABLE_REFS = new Set(['HEAD', 'main']);

/** Every upstream link in `text`, as {repo, ref, path, anchor, href}. */
export function upstreamLinks(text) {
  const links = [];
  for (const match of text.matchAll(LINK)) {
    const [href, repo, , rest] = match;
    const [location, anchor = ''] = rest.split('#', 2);
    const slash = location.indexOf('/');
    const ref = slash < 0 ? location : location.slice(0, slash);
    const path = slash < 0 ? '' : location.slice(slash + 1).split('?')[0].replace(/\/+$/u, '');
    links.push({ repo, ref, path: decodeURIComponent(path), anchor: decodeURIComponent(anchor), href });
  }
  return links;
}

/** Problems that need no checkout: a link pinned to a branch that can vanish, or one without a path. */
export function upstreamLinkShapeProblem(link) {
  if (!STABLE_REFS.has(link.ref)) return `${link.href} names ref ${link.ref}; link HEAD or main`;
  if (!link.path) return `${link.href} names no path`;
  return null;
}

/** GitHub's heading anchors for a Markdown document (duplicates get -1, -2, ...). */
export function markdownAnchors(markdown) {
  const anchors = new Set();
  const seen = new Map();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(?:```|~~~)/u.test(line)) { fenced = !fenced; continue; }
    const heading = fenced ? null : /^#{1,6}\s+(.+?)\s*#*\s*$/u.exec(line);
    if (!heading) continue;
    const text = heading[1].replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1');
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/gu, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count ? `${base}-${count}` : base);
  }
  return anchors;
}
