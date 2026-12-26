// Redacted bounded error buffer and rate-limited ephemeral telemetry forwarder.
// Writes zero durable Chronolog records.
import type { Signals } from '@tendriller/core/signals';

// Match real secret parameter/field names on segment boundaries so ordinary diagnostic
// fields ("code", "statusCode", "author", "signal", "design", "publicKey") stay readable.
const SECRET_FIELD = String.raw`(?:[a-z0-9]{1,32}[._-]){0,3}(?:(?:access|id|refresh|auth|bearer|csrf|xsrf|oauth|session|api|client|private|signing|wrap|master|encryption)?[._-]?(?:token|secret|password|passwd|pwd|credential)|(?:api|private|access|signing|secret|wrap|master|encryption)[._-]?key|(?:auth|oauth|verify|reset|invite)[._-]?code|session[._-]?id|authorization|signature)(?:[._-][a-z0-9]{1,32}){0,2}`;
const URL_SECRET_PARAM = String.raw`(?:${SECRET_FIELD}|code|key|auth|session|sig)`;
const REDACTIONS: [RegExp, string | ((match: string, ...groups: string[]) => string)][] = [
  // Query and fragment parameters (OAuth implicit flows return tokens after #).
  [new RegExp(String.raw`([?&#;]${URL_SECRET_PARAM}=)[^&#\s]+`, 'gi'), '$1[redacted]'],
  // JSON fields quoted in an error message, such as a failed response body.
  [new RegExp(String.raw`("${SECRET_FIELD}"\s*:\s*")(?:[^"\\]|\\.)*`, 'gi'), '$1[redacted]'],
  // Credentials in a URL's user information: https://user:password@host/.
  [/(\b[a-z][a-z0-9+.-]{0,31}:\/\/[^\s/:@]{0,256}:)[^\s/@]+@/gi, '$1[redacted]@'],
  // An Authorization header's whole value, whatever its scheme: Digest and custom schemes carry
  // credentials after spaces, quotes and commas. The scheme word stays readable. A quoted value
  // ends at its closing quote, so later headers on the same line are still redacted; an unquoted
  // or unclosed value runs to the end of the line.
  [/(Authorization\s*[:=]\s*)(?:(["'])((?:(?!\2)[^\r\n])*)\2|(["']?)([^\r\n]*))/gi,
    (_match, head, quote, quoted, openQuote, rest) => quote
      ? `${head ?? ''}${quote}${redactAuthorizationValue(quoted ?? '')}${quote}`
      : `${head ?? ''}${openQuote ?? ''}${redactAuthorizationValue(rest ?? '')}`],
  [/(Bearer\s+)(?!\[redacted\])[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]'],
  // A Tendriller page URL carries its capability key in /s/<key>/; stack traces repeat it.
  [/(\/s\/)[a-z0-9]{12,}(?![a-z0-9])/gi, '$1[redacted]'],
];

function redactAuthorizationValue(value: string): string {
  const scheme = /^([A-Za-z][\w-]{0,31})\s+\S/.exec(value);
  return `${scheme ? `${scheme[1]} ` : ''}[redacted]`;
}

export function redactDiagnosticText(text: unknown, maxLength = 500): string {
  let cleaned = typeof text === 'string'
    ? text
    : text instanceof Error
      ? text.message
      : typeof text === 'number' || typeof text === 'boolean' || typeof text === 'bigint'
        ? String(text)
        : '';
  for (const [pattern, replacement] of REDACTIONS) {
    // `replace` is typed per kind of replacement, not for their union.
    cleaned = typeof replacement === 'string' ? cleaned.replace(pattern, replacement) : cleaned.replace(pattern, replacement);
  }
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength - 1) + '…' : cleaned;
}

export type Diagnostic = {
  id: string;
  at: number;
  kind: string;
  message: string;
  context?: string;
};

export interface DiagnosticSession {
  signals?: Pick<Signals, 'send'>;
  status?: { connectedPeers?: number };
}

export interface CreateDiagnosticForwarderOptions {
  session?: DiagnosticSession;
  topic?: string;
  maxBuffered?: number;
  maxPerMinute?: number;
}

export function createDiagnosticForwarder({
  session,
  topic = 'dev/telemetry',
  maxBuffered = 30,
  maxPerMinute = 30,
}: CreateDiagnosticForwarderOptions = {}) {
  const buffer: Diagnostic[] = [];
  const sentIds = new Set<string>();
  const stamps: number[] = [];

  const allowSend = (now: number): boolean => {
    while (stamps[0] !== undefined && now - stamps[0] > 60_000) stamps.shift();
    if (stamps.length >= maxPerMinute) return false;
    stamps.push(now);
    return true;
  };

  // A page session counts the page's log service as its one peer while it reaches it
  const connected = (): boolean => (session?.status?.connectedPeers ?? 0) > 0;

  const forward = (entry: Diagnostic, now = Date.now()): boolean => {
    if (!session?.signals || sentIds.has(entry.id) || !connected() || !allowSend(now)) return false;
    sentIds.add(entry.id);
    void session.signals.send(topic, { kind: 'error', entry }, { ttlMs: 30_000 }).catch(() => {});
    return true;
  };

  return Object.freeze({
    record(
      { id, kind = 'error', message, context }: { id?: string; kind?: string; message?: unknown; context?: unknown },
      now = Date.now(),
    ): Diagnostic {
      const entry: Diagnostic = {
        id: id || `${now}-${buffer.length}`,
        at: now,
        kind,
        message: redactDiagnosticText(message),
        ...(context ? { context: redactDiagnosticText(context, 160) } : {}),
      };
      buffer.push(entry);
      if (buffer.length > maxBuffered) buffer.splice(0, buffer.length - maxBuffered);
      forward(entry, now);
      return entry;
    },
    flush(now = Date.now()): number {
      let count = 0;
      for (const entry of buffer) if (forward(entry, now)) count++;
      return count;
    },
    list: (): Diagnostic[] => buffer.slice(),
  });
}
