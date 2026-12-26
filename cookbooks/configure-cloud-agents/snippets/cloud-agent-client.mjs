// Adaptable browser helpers for discovering and idempotently invoking attached
// account-owned Cloud Agents (`/_tendril/agents/cloud` & `:handle`), plus
// pre-flight handle, SSRF-safe base URL, and least-privilege attachment checks.

const HANDLE_RE = /^[a-z][a-z0-9_-]{1,31}$/u;
const PAGE_ID_RE = /^[a-z2-7]{12}$/u;
const RESERVED_HANDLES = new Set([
  'agent', 'default', 'unnamed', 'personal-agent', 'system',
  'owner', 'guest', 'admin', 'all', 'everyone', 'here',
]);
const TRIGGER_POLICIES = new Set(['members', 'owner_only', 'public_demo']);
const CAPABILITY_KEYS = /** @type {const} */ ([
  'read', 'write', 'os', 'source', 'desktop', 'publish', 'createPages',
]);

/**
 * @typedef {'members' | 'owner_only' | 'public_demo'} CloudAgentTriggerPolicy
 * @typedef {{
 *   read: boolean,
 *   write: boolean,
 *   os: boolean,
 *   source: boolean,
 *   desktop: boolean,
 *   publish: boolean,
 *   createPages: boolean,
 * }} CloudAgentCapabilities
 * @typedef {{
 *   id: string,
 *   handle: string,
 *   bio?: string,
 *   provider?: string,
 *   model?: string,
 *   triggerPolicy?: CloudAgentTriggerPolicy,
 *   capabilities?: Partial<CloudAgentCapabilities>,
 * }} AttachedCloudAgent
 */

/**
 * Validate a Cloud Agent handle using the host's exact naming rules.
 * @param {string} raw
 */
export function validateCloudHandle(raw) {
  if (typeof raw !== 'string') throw new TypeError('Agent handle must be a string.');
  const handle = raw.trim().toLowerCase().replace(/^@+/, '');
  if (!HANDLE_RE.test(handle)) {
    throw new RangeError('Handle must be 2–32 lowercase letters, digits, hyphens, or underscores starting with a letter.');
  }
  if (RESERVED_HANDLES.has(handle)) {
    throw new RangeError(`Handle "@${handle}" is reserved; choose a descriptive handle.`);
  }
  return handle;
}

/**
 * Validate an optional custom BYOK provider `baseUrl` against HTTPS + SSRF rules.
 * @param {string | null | undefined} raw
 */
export function validateHttpsBaseUrl(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  let parsed;
  try { parsed = new URL(String(raw).trim()); }
  catch { throw new RangeError('Enter a valid https:// base URL.'); }
  if (parsed.protocol !== 'https:') {
    throw new RangeError('Custom provider base URLs must use https://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new RangeError('Custom provider base URL cannot target a private, link-local, or loopback host.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Build a least-privilege attachment payload for `POST /api/account/cloud-agents/:id/attachments`.
 * Keeps `publish: false` and `createPages: false` unless explicitly opted in.
 * @param {{
 *   pageId: string,
 *   triggerPolicy?: CloudAgentTriggerPolicy,
 *   capabilities?: Partial<CloudAgentCapabilities>,
 *   autoReply?: boolean,
 * }} input
 */
export function buildAttachmentPayload(input) {
  const pageId = String(input?.pageId ?? '').trim();
  if (!PAGE_ID_RE.test(pageId)) {
    throw new RangeError('pageId must be a 12-character base32 tendril ID.');
  }
  const triggerPolicy = input.triggerPolicy ?? 'members';
  if (!TRIGGER_POLICIES.has(triggerPolicy)) {
    throw new RangeError('triggerPolicy must be members, owner_only, or public_demo.');
  }
  /** @type {CloudAgentCapabilities} */
  const defaults = {
    read: true,
    write: true,
    os: true,
    source: true,
    desktop: true,
    publish: false,
    createPages: false,
  };
  const supplied = input.capabilities ?? {};
  for (const key of Object.keys(supplied)) {
    if (!/** @type {readonly string[]} */ (CAPABILITY_KEYS).includes(key)) {
      throw new RangeError(`Unknown capability "${key}".`);
    }
  }
  /** @type {CloudAgentCapabilities} */
  const capabilities = {
    read: typeof supplied.read === 'boolean' ? supplied.read : defaults.read,
    write: typeof supplied.write === 'boolean' ? supplied.write : defaults.write,
    os: typeof supplied.os === 'boolean' ? supplied.os : defaults.os,
    source: typeof supplied.source === 'boolean' ? supplied.source : defaults.source,
    desktop: typeof supplied.desktop === 'boolean' ? supplied.desktop : defaults.desktop,
    publish: typeof supplied.publish === 'boolean' ? supplied.publish : defaults.publish,
    createPages: typeof supplied.createPages === 'boolean' ? supplied.createPages : defaults.createPages,
  };
  return {
    pageId,
    triggerPolicy,
    capabilities,
    autoReply: input.autoReply === true,
  };
}

/** @param {string} base */
function normalizeBase(base) {
  if (!base) return './';
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * Create a lightweight browser client for invoking attached Cloud Agents
 * (`/_tendril/agents/cloud` and `/_tendril/agents/cloud/:handle`) with
 * offline-safe discovery and idempotent `requestId` reconciliation.
 * @param {{ base?: string, fetch?: typeof globalThis.fetch }} [options]
 */
export function createCloudAgentClient(options = {}) {
  const base = normalizeBase(options.base ?? './');
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);

  /**
   * Discover Cloud Agents attached to this page and permitted for the current caller.
   * Never throws offline — returns `{ available: false, reason: 'offline', agents: [] }`.
   * @param {{ signal?: AbortSignal }} [callOpts]
   */
  async function list(callOpts = {}) {
    try {
      const res = await fetcher(`${base}_tendril/agents/cloud`, {
        method: 'GET',
        credentials: 'same-origin',
        ...(callOpts.signal ? { signal: callOpts.signal } : {}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data !== 'object') {
        return {
          available: false,
          reason: data?.error?.code || `http_${res.status}`,
          agents: /** @type {AttachedCloudAgent[]} */ ([]),
        };
      }
      return {
        available: data.available === true,
        reason: typeof data.reason === 'string' ? data.reason : (data.available ? 'ready' : 'unavailable'),
        model: typeof data.model === 'string' ? data.model : null,
        agents: Array.isArray(data.agents) ? /** @type {AttachedCloudAgent[]} */ (data.agents) : [],
      };
    } catch {
      return {
        available: false,
        reason: 'offline',
        agents: /** @type {AttachedCloudAgent[]} */ ([]),
      };
    }
  }

  /**
   * @param {Response} res
   * @param {string} fallbackMsg
   */
  async function parseTurnResponse(res, fallbackMsg) {
    const data = await res.json().catch(() => null);
    if (res.ok) return { status: /** @type {'completed'} */ ('completed'), result: data };
    const code = data?.error?.code || 'cloud_agent_failed';
    if (res.status === 409 && code === 'request_pending') {
      const retryAfter = Number(res.headers.get('Retry-After')) || 4;
      return { status: /** @type {'pending'} */ ('pending'), retryAfterSec: retryAfter, result: null };
    }
    const err = /** @type {Error & { status?: number, code?: string, detail?: unknown }} */ (
      new Error(data?.error?.message || `${fallbackMsg} (${res.status})`)
    );
    err.status = res.status;
    err.code = code;
    err.detail = data?.error;
    throw err;
  }

  /**
   * Invoke an attached Cloud Agent with a stable `requestId` so retries after an
   * uncertain disconnect never duplicate model turns or tool writes.
   * @param {{
   *   handle?: string,
   *   text: string,
   *   room?: string,
   *   requestId?: string,
   *   postReplyToChat?: boolean,
   *   signal?: AbortSignal,
   * }} params
   */
  async function invoke(params) {
    const text = String(params?.text ?? '').trim();
    if (!text) throw new RangeError('Provide a non-empty prompt text.');
    const handle = params.handle ? validateCloudHandle(params.handle) : null;
    const requestId = params.requestId && params.requestId.trim()
      ? params.requestId.trim().slice(0, 128)
      : crypto.randomUUID();
    const url = handle
      ? `${base}_tendril/agents/cloud/${encodeURIComponent(handle)}`
      : `${base}_tendril/agents/cloud`;
    const res = await fetcher(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId,
        text,
        room: params.room || 'main',
        postReplyToChat: params.postReplyToChat === true,
      }),
      ...(params.signal ? { signal: params.signal } : {}),
    });
    const parsed = await parseTurnResponse(res, 'Cloud Agent invocation failed');
    return { ...parsed, requestId };
  }

  /**
   * Reconcile an uncertain turn by polling `GET /_tendril/agents/cloud[/:handle]?requestId=...`.
   * @param {{ handle?: string, requestId: string, signal?: AbortSignal }} params
   */
  async function reconcile(params) {
    const requestId = String(params?.requestId ?? '').trim();
    if (!requestId) throw new RangeError('requestId is required to reconcile a Cloud Agent turn.');
    const handle = params.handle ? validateCloudHandle(params.handle) : null;
    const path = handle
      ? `${base}_tendril/agents/cloud/${encodeURIComponent(handle)}`
      : `${base}_tendril/agents/cloud`;
    const res = await fetcher(`${path}?requestId=${encodeURIComponent(requestId)}`, {
      method: 'GET',
      credentials: 'same-origin',
      ...(params.signal ? { signal: params.signal } : {}),
    });
    const parsed = await parseTurnResponse(res, 'Cloud Agent reconciliation failed');
    return { ...parsed, requestId };
  }

  return Object.freeze({ list, invoke, reconcile });
}
