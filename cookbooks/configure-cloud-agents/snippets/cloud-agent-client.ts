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
const CAPABILITY_KEYS = ['read', 'write', 'os', 'source', 'desktop', 'publish', 'createPages'] as const;

export type CloudAgentTriggerPolicy = 'members' | 'owner_only' | 'public_demo';
export type CloudAgentCapabilities = Record<(typeof CAPABILITY_KEYS)[number], boolean>;

export interface AttachedCloudAgent {
  id: string;
  handle: string;
  bio?: string;
  provider?: string;
  model?: string;
  triggerPolicy?: CloudAgentTriggerPolicy;
  capabilities?: Partial<CloudAgentCapabilities>;
}

/** A completed turn, as the page endpoint returns it. */
export interface CloudAgentTurn {
  ok: boolean;
  reply: string;
  modelId: string;
  toolCalls: ReadonlyArray<{ name: string }>;
}

export type CloudAgentTurnOutcome =
  | { status: 'completed'; result: CloudAgentTurn }
  | { status: 'pending'; retryAfterSec: number; result: null };

interface ErrorBody { error?: { code?: string; message?: string } }

/** Validate a Cloud Agent handle using the host's exact naming rules. */
export function validateCloudHandle(raw: string): string {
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

function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase();
  const bare = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (
    bare === 'localhost' ||
    bare.endsWith('.localhost') ||
    bare.endsWith('.local') ||
    bare.endsWith('.internal') ||
    bare === '::' ||
    bare === '::1'
  ) {
    return true;
  }
  const isPrivateIpv4 = (ip: string): boolean => (
    /^0\./.test(ip) ||
    /^10\./.test(ip) ||
    /^127\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  );
  if (isPrivateIpv4(bare)) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(bare) || /^fe[89ab][0-9a-f]:/i.test(bare)) return true;
  // IPv4-mapped IPv6 (`::ffff:a.b.c.d` or WHATWG-normalized `::ffff:XXYY:ZZWW`).
  const mappedDotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(bare)?.[1];
  if (mappedDotted && isPrivateIpv4(mappedDotted)) return true;
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(bare);
  if (mappedHex?.[1] && mappedHex[2]) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateIpv4(`${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`);
  }
  return false;
}

/** Validate an optional custom BYOK provider `baseUrl` against HTTPS + SSRF rules. */
export function validateHttpsBaseUrl(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  let parsed: URL;
  try { parsed = new URL(String(raw).trim()); }
  catch { throw new RangeError('Enter a valid https:// base URL.'); }
  if (parsed.protocol !== 'https:') {
    throw new RangeError('Custom provider base URLs must use https://.');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new RangeError('Custom provider base URL cannot target a private, link-local, or loopback host.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Build a least-privilege attachment payload for `POST /api/account/cloud-agents/:id/attachments`.
 * Keeps `publish: false` and `createPages: false` unless explicitly opted in.
 */
export function buildAttachmentPayload(input: {
  pageId: string;
  triggerPolicy?: CloudAgentTriggerPolicy;
  capabilities?: Partial<CloudAgentCapabilities>;
  autoReply?: boolean;
}) {
  const pageId = String(input?.pageId ?? '').trim();
  if (!PAGE_ID_RE.test(pageId)) {
    throw new RangeError('pageId must be a 12-character base32 tendril ID.');
  }
  const triggerPolicy = input.triggerPolicy ?? 'members';
  if (!TRIGGER_POLICIES.has(triggerPolicy)) {
    throw new RangeError('triggerPolicy must be members, owner_only, or public_demo.');
  }
  const defaults: CloudAgentCapabilities = {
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
    if (!(CAPABILITY_KEYS as readonly string[]).includes(key)) {
      throw new RangeError(`Unknown capability "${key}".`);
    }
  }
  const capabilities: CloudAgentCapabilities = {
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

function normalizeBase(base: string): string {
  if (!base) return './';
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * Create a lightweight browser client for invoking attached Cloud Agents
 * (`/_tendril/agents/cloud` and `/_tendril/agents/cloud/:handle`) with
 * offline-safe discovery and idempotent `requestId` reconciliation.
 */
export function createCloudAgentClient(options: { base?: string; fetch?: typeof globalThis.fetch } = {}) {
  const base = normalizeBase(options.base ?? './');
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);

  /**
   * Discover Cloud Agents attached to this page and permitted for the current caller.
   * Never throws offline — returns `{ available: false, reason: 'offline', agents: [] }`.
   */
  async function list(callOpts: { signal?: AbortSignal } = {}) {
    try {
      const res = await fetcher(`${base}_tendril/agents/cloud`, {
        method: 'GET',
        credentials: 'same-origin',
        ...(callOpts.signal ? { signal: callOpts.signal } : {}),
      });
      const data = await res.json().catch(() => null) as
        (ErrorBody & { available?: boolean; reason?: unknown; model?: unknown; agents?: unknown }) | null;
      if (!res.ok || !data || typeof data !== 'object') {
        return {
          available: false,
          reason: data?.error?.code || `http_${res.status}`,
          agents: [] as AttachedCloudAgent[],
        };
      }
      return {
        available: data.available === true,
        reason: typeof data.reason === 'string' ? data.reason : (data.available ? 'ready' : 'unavailable'),
        model: typeof data.model === 'string' ? data.model : null,
        agents: Array.isArray(data.agents) ? data.agents as AttachedCloudAgent[] : [],
      };
    } catch {
      return {
        available: false,
        reason: 'offline',
        agents: [] as AttachedCloudAgent[],
      };
    }
  }

  async function parseTurnResponse(res: Response, fallbackMsg: string): Promise<CloudAgentTurnOutcome> {
    const data = await res.json().catch(() => null) as (ErrorBody & CloudAgentTurn) | null;
    if (res.ok && data) return { status: 'completed', result: data };
    const code = data?.error?.code || 'cloud_agent_failed';
    if (res.status === 409 && code === 'request_pending') {
      const retryAfter = Number(res.headers.get('Retry-After')) || 4;
      return { status: 'pending', retryAfterSec: retryAfter, result: null };
    }
    throw Object.assign(new Error(data?.error?.message || `${fallbackMsg} (${res.status})`), {
      status: res.status,
      code,
      detail: data?.error,
    });
  }

  /**
   * Invoke an attached Cloud Agent with a stable `requestId` so retries after an
   * uncertain disconnect never duplicate model turns or tool writes.
   */
  async function invoke(params: {
    handle?: string;
    text: string;
    room?: string;
    requestId?: string;
    postReplyToChat?: boolean;
    signal?: AbortSignal;
  }) {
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
   */
  async function reconcile(params: { handle?: string; requestId: string; signal?: AbortSignal }) {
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
