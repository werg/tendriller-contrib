import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, relative, dirname, sep } from 'node:path';

const required = ['id', 'title', 'summary'];
const arrays = ['tags', 'choices', 'capabilities', 'related', 'sources'];
const allowedEvidence = new Set(['explained', 'exercised', 'used']);
export const CANONICAL_GROUPS = Object.freeze([
  'Build and evolve',
  'Data and state',
  'Access, privacy and governance',
  'Coordination and agents',
  'Media, sensors and live views',
  'Verification and operations',
]);
const canonicalGroupSet = new Set(CANONICAL_GROUPS);
export const ALLOWED_SOURCE_REPOS = Object.freeze(['tendriller', 'chronolog', 'chronolog-os', 'tendriller-contrib']);
const allowedSourceRepoSet = new Set(ALLOWED_SOURCE_REPOS);
export const BANNED_LEGACY_TERMS = Object.freeze([
  'crypto@5',
  'SEQUENCE_PROOFS.md',
  'server/node-service.mjs',
  'sync-v3',
  'bootstrap=1',
  'pull/197',
  'ctx.observe',
  'hpke-tree-mlkem768',
  'chronolog/vaults',
  'session.observations',
  'wait_for_owner',
  'tendril os chat wait',
  'log-observations',
  'verified-observations',
]);

/**
 * @typedef {{ id: string, title: string, summary: string, tags?: string[], choices?: string[], capabilities?: string[],
 *     related?: string[], sources?: string[], evidence?: string, verifiedBy?: string | string[], group: string }} CookbookMetadata
 * @typedef {CookbookMetadata & { path: string, body: string, runnable: boolean, snippets: string[] }} Cookbook
 * @typedef {CookbookMetadata & { path: string, body?: string, runnable?: boolean }} ListedCookbook what listing an entry needs
 */

// Cookbook metadata is deliberately a small, readable frontmatter subset:
// top-level strings and string arrays. No executable tags, aliases, nesting, or
// implicit scalar coercion. JSON strings/arrays are also valid YAML notation.
/** @param {string} source */
export function parseCookbook(source, path = 'COOKBOOK.md') {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!match) throw new Error(`${path}: expected frontmatter delimited by ---`);
  /** @type {Record<string, unknown>} */
  const fields = Object.create(null);
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const field = /^([a-z][a-zA-Z0-9_]*):\s*(.*)$/.exec(line);
    if (!field) throw new Error(`${path}: metadata must use top-level key: value lines`);
    const [, key, raw] = field;
    if (Object.hasOwn(fields, key)) throw new Error(`${path}: duplicate metadata ${key}`);
    /** @type {any} a string, then the list it spells */
    let value = raw.trim();
    if (value.startsWith('"') || value.startsWith('[')) {
      try { value = JSON.parse(value); }
      catch {
        if (/^\[[a-z0-9 _-]*(?:,[a-z0-9 _-]*)*\]$/i.test(value)) value = value.slice(1, -1).split(',').map((/** @type {string} */ v) => v.trim()).filter(Boolean);
        else throw new Error(`${path}: use a quoted string or a JSON/string list for ${key}`);
      }
    } else if (value.startsWith("'")) {
      if (!value.endsWith("'")) throw new Error(`${path}: unclosed quoted value for ${key}`);
      value = value.slice(1, -1).replaceAll("''", "'");
    }
    fields[key] = value;
  }
  for (const key of required) { const value = fields[key]; if (typeof value !== 'string' || !value.trim()) throw new Error(`${path}: ${key} is required`); }
  // Every other field is checked below.
  const metadata = /** @type {CookbookMetadata} */ (/** @type {unknown} */ (fields));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(metadata.id)) throw new Error(`${path}: id must be a stable lowercase slug`);
  for (const key of arrays) { const list = fields[key]; if (list !== undefined && (!Array.isArray(list) || list.some((/** @type {unknown} */ v) => typeof v !== 'string' || !v.trim()))) throw new Error(`${path}: ${key} must contain nonempty strings`); }
  if (metadata.evidence !== undefined && !allowedEvidence.has(metadata.evidence)) throw new Error(`${path}: unknown evidence state`);
  if (metadata.verifiedBy !== undefined) {
    const valid = (typeof metadata.verifiedBy === 'string' && Boolean(metadata.verifiedBy.trim()))
      || (Array.isArray(metadata.verifiedBy) && metadata.verifiedBy.length > 0 && metadata.verifiedBy.every(v => typeof v === 'string' && Boolean(v.trim())));
    if (!valid) throw new Error(`${path}: verifiedBy must be a nonempty string or list of nonempty strings`);
  }
  if (typeof metadata.group !== 'string' || !canonicalGroupSet.has(metadata.group)) {
    throw new Error(`${path}: group must be one of ${CANONICAL_GROUPS.join(', ')}`);
  }
  if (!match[2].trim()) throw new Error(`${path}: the guide body is empty`);
  return { metadata, body: match[2].trim() };
}

/** @param {string} root
 * @returns {Cookbook[]} */
export function readCookbooks(root) {
  const directory = resolve(root, 'cookbooks');
  const entries = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a,b) => a.name.localeCompare(b.name));
  const found = entries.map(entry => {
    const base = `cookbooks/${entry.name}`;
    const path = `${base}/COOKBOOK.md`;
    const { metadata, body } = parseCookbook(readFileSync(resolve(root, path), 'utf8'), path);
    if (metadata.id !== entry.name) throw new Error(`${path}: id must match its directory`);
    const snippetsDir = resolve(root, base, 'snippets');
    const checksDir = resolve(root, base, 'checks');
    const snippets = existsSync(snippetsDir)
      ? walk(snippetsDir).map(file => relative(root, file).replaceAll('\\', '/'))
      : [];
    const checks = existsSync(checksDir)
      ? walk(checksDir).filter(file => /\.(?:m?js|ts)$/.test(file)).map(file => relative(root, file).replaceAll('\\', '/'))
      : [];
    const runnable = snippets.length > 0 || checks.length > 0;
    const hasVerifiedBy = typeof metadata.verifiedBy === 'string'
      ? Boolean(metadata.verifiedBy.trim())
      : Array.isArray(metadata.verifiedBy) && metadata.verifiedBy.length > 0;
    if (metadata.evidence === 'exercised' && !runnable && !hasVerifiedBy) {
      throw new Error(`${path}: evidence "exercised" requires runnable checks/ or snippets/ or explicit verifiedBy metadata`);
    }
    return { ...metadata, path, body, runnable, snippets };
  });
  const ids = new Set(found.map(entry => entry.id));
  if (ids.size !== found.length) throw new Error('Duplicate cookbook IDs');
  for (const entry of found) for (const id of entry.related || []) if (!ids.has(id)) throw new Error(`${entry.path}: unknown related cookbook ${id}`);
  return found;
}

export const SHARED_GUIDANCE = 'Inspect the task and existing page before choosing an approach. Explain consequential tradeoffs and a plausible alternative. Implement in the page\'s own style, structure, and ordinary web technology. Treat example state paths, markup, and parameters as choices. Preserve platform guarantees and verify relevant failure cases. Reading a cookbook does not install software or activate a trusted capability.';

/** @param {Pick<Cookbook, 'path' | 'summary'>} entry */
export function agentPrompt(entry, sourceBase = 'https://github.com/werg/tendriller-contrib/blob/main') {
  return `Read ${sourceBase}/${entry.path}. ${entry.summary} Reading this cookbook does not install software or activate a trusted capability.`;
}

/** @param {ListedCookbook[]} entries
 * @param {string} [sourceBase] */
export function readingCatalog(entries, sourceBase) {
  return {
    format: 'tendriller-cookbooks',
    version: 1,
    guidance: SHARED_GUIDANCE,
    cookbooks: entries.map(({ body, ...entry }) => ({ ...entry, prompt: agentPrompt(entry, sourceBase) })),
  };
}

/** @param {string} directory
 * @returns {string[]} */
export function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(entry => entry.isDirectory() ? walk(resolve(directory, entry.name)) : [resolve(directory, entry.name)]);
}

/**
 * Extract GitHub-style heading anchors (and explicit HTML `<a id/name>` anchors) from Markdown,
 * ignoring headings inside fenced code blocks.
 * @param {string} source
 * @returns {Set<string>}
 */
export function extractMarkdownAnchors(source) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @type {Set<string>} */
  const anchors = new Set();
  /** @type {string | null} */
  let fence = null;
  for (const line of source.split(/\r?\n/)) {
    const fm = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fm) {
      if (!fence) fence = fm[1][0];
      else if (fm[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    for (const htmlAnchor of line.matchAll(/<a\s+[^>]*(?:id|name)=["']([^"']+)["']/gi)) {
      anchors.add(htmlAnchor[1]);
    }
    const hm = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!hm) continue;
    const text = hm[1]
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[*_~]/g, '')
      .trim()
      .toLowerCase();
    const slug = text.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const seen = counts.get(slug) ?? 0;
    counts.set(slug, seen + 1);
    anchors.add(seen === 0 ? slug : `${slug}-${seen}`);
  }
  return anchors;
}

/**
 * Strip fenced code blocks from Markdown so example snippets do not produce false link matches.
 * @param {string} source
 */
export function stripCodeFences(source) {
  /** @type {string | null} */
  let fence = null;
  return source.split(/\r?\n/).map(line => {
    const fm = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fm) {
      if (!fence) fence = fm[1][0];
      else if (fm[1][0] === fence) fence = null;
      return '';
    }
    return fence ? '' : line;
  }).join('\n');
}

/** @param {string} root
 * @param {string[]} paths */
export function validateLocalLinks(root, paths) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Map<string, Set<string>>} */
  const anchorCache = new Map();
  const anchorsFor = (/** @type {string} */ file) => {
    let cached = anchorCache.get(file);
    if (!cached) {
      cached = extractMarkdownAnchors(readFileSync(file, 'utf8'));
      anchorCache.set(file, cached);
    }
    return cached;
  };
  for (const path of paths) {
    const source = stripCodeFences(readFileSync(path, 'utf8'));
    for (const match of source.matchAll(/\[[^\]]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const href = match[1];
      if (/^(?:https?:|mailto:)/.test(href)) continue;
      if (href.startsWith('#')) {
        let fragment;
        try { fragment = decodeURIComponent(href.slice(1)); } catch { errors.push(`${relative(root, path)}: invalid anchor ${href}`); continue; }
        if (path.endsWith('.md') && !anchorsFor(path).has(fragment)) {
          errors.push(`${relative(root, path)}: missing local anchor ${href}`);
        }
        continue;
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) { errors.push(`${relative(root, path)}: unsupported link ${href}`); continue; }
      const hashIndex = href.indexOf('#');
      const rawPath = hashIndex === -1 ? href : href.slice(0, hashIndex);
      const rawFragment = hashIndex === -1 ? null : href.slice(hashIndex + 1);
      let decoded;
      try { decoded = decodeURIComponent(rawPath.split('?')[0]); } catch { errors.push(`${relative(root, path)}: invalid link ${href}`); continue; }
      const target = resolve(dirname(path), decoded);
      const rel = relative(root, target);
      if (rel === '..' || rel.startsWith('..' + sep)) { errors.push(`${relative(root, path)}: link escapes the collection: ${href}`); continue; }
      if (!existsSync(target)) { errors.push(`${relative(root, path)}: missing ${href}`); continue; }
      if (rawFragment !== null && target.endsWith('.md')) {
        let fragment;
        try { fragment = decodeURIComponent(rawFragment); } catch { errors.push(`${relative(root, path)}: invalid anchor ${href}`); continue; }
        if (!anchorsFor(target).has(fragment)) {
          errors.push(`${relative(root, path)}: missing anchor #${fragment} in ${relative(root, target)}`);
        }
      }
    }
  }
  return errors;
}

/**
 * Validate `sources:` entries use `<repo>:<path>` (with known repo prefix) and verify local
 * `tendriller-contrib:` paths exist.
 * @param {string} root
 * @param {Cookbook[]} entries
 * @returns {string[]}
 */
export function validateSourcesFormat(root, entries) {
  /** @type {string[]} */
  const errors = [];
  for (const entry of entries) {
    for (const source of entry.sources || []) {
      const match = /^([a-z0-9-]+):([^\s#]+)(?:#([^\s]+))?$/.exec(source);
      if (!match || !allowedSourceRepoSet.has(match[1])) {
        errors.push(`${entry.path}: invalid source "${source}" (expected <${ALLOWED_SOURCE_REPOS.join('|')}>:<path>)`);
        continue;
      }
      const [, repo, targetPath, fragment] = match;
      if (repo === 'tendriller-contrib') {
        const resolved = resolve(root, targetPath);
        const rel = relative(root, resolved);
        if (rel === '..' || rel.startsWith('..' + sep) || !existsSync(resolved)) {
          errors.push(`${entry.path}: missing local source ${source}`);
        } else if (fragment && resolved.endsWith('.md') && !extractMarkdownAnchors(readFileSync(resolved, 'utf8')).has(fragment)) {
          errors.push(`${entry.path}: missing anchor in local source ${source}`);
        }
      }
    }
  }
  return errors;
}

/**
 * Scan content files for banned legacy terms that should never regress into docs or templates.
 * @param {string} root
 * @param {string[]} paths
 * @returns {string[]}
 */
export function scanBannedTerms(root, paths) {
  /** @type {string[]} */
  const errors = [];
  for (const path of paths) {
    if (!existsSync(path)) continue;
    const lines = readFileSync(path, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const term of BANNED_LEGACY_TERMS) {
        if (lines[i].includes(term)) {
          errors.push(`${relative(root, path)}:${i + 1}: banned legacy term "${term}"`);
        }
      }
    }
  }
  return errors;
}
