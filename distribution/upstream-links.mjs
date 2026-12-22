// Links from the reading content into the upstream Tendriller and Chronolog
// repositories. check-checkpoints.mjs resolves each one at the pinned CI commit,
// so a renamed or removed upstream document fails the build instead of a reader.
const LINK = /https:\/\/github\.com\/werg\/(tendriller|chronolog)\/(blob|tree)\/([^\s)>"'`]+)/gu;
// HEAD and main follow the repository; any other ref (a feature branch) disappears when it merges.
const STABLE_REFS = new Set(['HEAD', 'main']);

/** Every upstream link in `text`, as {repo, ref, path, anchor, href}. */
/** @param {string} text */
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
/** @param {{ href: string, ref: string, path: string }} link */
export function upstreamLinkShapeProblem(link) {
  if (!STABLE_REFS.has(link.ref)) return `${link.href} names ref ${link.ref}; link HEAD or main`;
  if (!link.path) return `${link.href} names no path`;
  return null;
}

/** GitHub's heading anchors for a Markdown document (duplicates get -1, -2, ..., skipping any in use). */
/** @param {string} markdown */
export function markdownAnchors(markdown) {
  const anchors = new Set();
  const seen = new Map();
  const add = (/** @type {string} */ text) => {
    const base = headingSlug(text);
    let anchor = base;
    while (anchors.has(anchor)) {
      const count = (seen.get(base) ?? 0) + 1;
      seen.set(base, count);
      anchor = `${base}-${count}`;
    }
    anchors.add(anchor);
  };
  let fence = null;
  let paragraph = [];
  for (const line of markdown.split(/\r?\n/u)) {
    if (fence) {
      const close = /^ {0,3}(`+|~+)[ \t]*$/u.exec(line);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      continue;
    }
    const open = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/u.exec(line);
    if (open) { fence = open[1]; paragraph = []; continue; }
    const atx = /^ {0,3}#{1,6}(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/u.exec(line);
    if (atx) { add(atx[1] ?? ''); paragraph = []; continue; }
    if (paragraph.length && /^ {0,3}(?:=+|-+)[ \t]*$/u.test(line)) { add(paragraph.join(' ')); paragraph = []; continue; }
    // Paragraph text is what a Setext underline turns into a heading: a blank line, a quote, a list
    // item, a table row or a thematic break ends it, and indented code cannot start one
    if (!line.trim() || /^ {0,3}(?:[>|]|[-*+](?:[ \t]|$)|\d{1,9}[.)](?:[ \t]|$)|(?:[*_][ \t]*){3,}$)/u.test(line)) paragraph = [];
    else if (paragraph.length || !/^(?: {4}|\t)/u.test(line)) paragraph.push(line.trim());
  }
  return anchors;
}

/** GitHub's slug for a heading's text: rendered text, lower case, punctuation dropped, spaces to dashes. */
/** @param {string} text */
function headingSlug(text) {
  const rendered = text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .split(/(`+[^`]*?`+)/u)
    // Outside code spans, a pair of underscore runs around text is emphasis markup; an unpaired or
    // escaped underscore is text and stays in the anchor
    .map((part, i) => i % 2 ? part : part.replace(/(^|[^\p{L}\p{N}_\\])(_+)(?=[\p{L}\p{N}])(.*?[\p{L}\p{N}])\2(?=$|[^\p{L}\p{N}_])/gu, '$1$3'))
    .join('');
  return rendered.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/gu, '-');
}
