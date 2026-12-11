// Redacted bounded error buffer and rate-limited ephemeral telemetry forwarder.
// Writes zero durable Chronolog records.

// A parameter or field is secret when its name contains one of these words, so
// access_token, id_token, api_key and client_secret are covered as well as token.
const SECRET_NAME = String.raw`[\w.-]{0,64}?(?:token|code|secret|key|auth|session|sig|password|passwd|pwd|credential)[\w.-]{0,64}`;
const REDACTIONS = [
  // Query and fragment parameters (OAuth implicit flows return tokens after #).
  [new RegExp(String.raw`([?&#;]${SECRET_NAME}=)[^&#\s]+`, 'gi'), '$1[redacted]'],
  // JSON fields quoted in an error message, such as a failed response body.
  [new RegExp(String.raw`("${SECRET_NAME}"\s*:\s*")(?:[^"\\]|\\.)*`, 'gi'), '$1[redacted]'],
  // Credentials in a URL's user information: https://user:password@host/.
  [/(\b[a-z][a-z0-9+.-]{0,31}:\/\/[^\s/:@]{0,256}:)[^\s/@]+@/gi, '$1[redacted]@'],
  // Authorization headers of any scheme, and bare bearer tokens.
  [/(Authorization\s*[:=]\s*["']?(?:Basic|Bearer|Digest)?\s*)[^\s"',;]+/gi, '$1[redacted]'],
  [/(Bearer\s+)(?!\[redacted\])[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]'],
  // A Tendriller page URL carries its capability key in /s/<key>/; stack traces repeat it.
  [/(\/s\/)[a-z0-9]{12,}(?![a-z0-9])/gi, '$1[redacted]'],
];

export function redactDiagnosticText(text, maxLength = 500) {
  let cleaned = String(text ?? '');
  for (const [pattern, replacement] of REDACTIONS) cleaned = cleaned.replace(pattern, replacement);
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength - 1) + '…' : cleaned;
}

export function createDiagnosticForwarder({
  session,
  topic = 'dev/telemetry',
  maxBuffered = 30,
  maxPerMinute = 30,
} = {}) {
  const buffer = [];
  const sentIds = new Set();
  const stamps = [];

  const allowSend = now => {
    while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
    if (stamps.length >= maxPerMinute) return false;
    stamps.push(now);
    return true;
  };

  // A page session counts the page's log service as its one peer while it reaches it
  const connected = () => (session?.status?.connectedPeers ?? 0) > 0;

  const forward = (entry, now = Date.now()) => {
    if (!session?.signals || sentIds.has(entry.id) || !connected() || !allowSend(now)) return false;
    sentIds.add(entry.id);
    void session.signals.send(topic, { kind: 'error', entry }, { ttlMs: 30_000 }).catch(() => {});
    return true;
  };

  return Object.freeze({
    record({ id, kind = 'error', message, context }, now = Date.now()) {
      const entry = {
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
    flush(now = Date.now()) {
      let count = 0;
      for (const entry of buffer) if (forward(entry, now)) count++;
      return count;
    },
    list: () => buffer.slice(),
  });
}
