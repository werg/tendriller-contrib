---
id: "report-page-diagnostics"
title: "Report live page errors and diagnostics to your agent"
summary: "Capture boot-to-runtime browser errors in a redacted ring buffer and stream live diagnostics over ephemeral signals."
group: "Verification and operations"
tags: ["diagnostics", "errors", "telemetry", "debugging"]
choices: ["Redacted local error ring buffer", "Ephemeral dev/telemetry signal stream", "Rate-limited console forwarding and copyable report"]
capabilities: ["signals"]
evidence: "exercised"
related: ["share-live-signals", "ingest-bounded-telemetry"]
---

# Report live page errors and diagnostics to your agent

When a person uses a Tendriller page on a phone or tablet away from your desk, browser DevTools are not open. Without structured client-to-agent feedback, an unhandled rejection, module boot error, or mobile layout failure stays invisible to the agent maintaining the page.

## Capture early, redact secrets, never burn journal quota

1. **Buffer from boot (`tendril.errors`):** The Tendriller runtime records `error` and `unhandledrejection` events from startup in a bounded 30-entry ring buffer persisted in `sessionStorage` per page, redacting query tokens and Bearer headers. **Page options → Diagnostics** lets the user copy a complete diagnostic bundle in one tap even while offline.
2. **Stream ephemerally when connected (`dev/telemetry`):** Forward buffered and live errors plus connectivity transitions over `session.signals.send('dev/telemetry', ...)`. Redact before buffering: a stack trace repeats the page URL, and its `/s/<key>/` segment is the page's capability key. Rate-limit and deduplicate so an error loop never floods signals, and write **zero durable Chronolog records**.
3. **Tail live from the agent terminal:** Run `tendril --page <slug> logs` (or `npm run logs` in the starter) to receive NDJSON error and health events straight from the user's device while hot-publishing fixes with `npm run deploy`.

## When the telemetry channel itself is silent

Successful local echo does not prove that the agent received `dev/telemetry`.
Signals are disposable: the page's log service relays them without storing them,
and a receiver drops a signed frame that has expired or comes from too far in the
future while reliable commands stay healthy. Keep the copyable local report
available, check both devices' clocks, and have the agent confirm what it
received (`tendril --page <slug> logs`). Avoid another heartbeat service or
durable telemetry stream merely to observe this failure.

## Runnable snippet and check

- [Bounded error buffer and signal forwarder](snippets/page-diagnostics.mjs)
- [Executable check](checks/page-diagnostics.test.mjs)

## Verify the failure cases

| Scenario | Expected observation |
| --- | --- |
| Error occurs before session connects | Buffered locally and flushed once connected; still copyable offline. |
| URL or error contains `?token=...`, `?access_token=...`, `#id_token=...`, a `"client_secret"` field, `https://user:password@host`, an `Authorization` or `Bearer ...` header, or a page URL's `/s/<key>/` | Secret is replaced with `[redacted]` before storage or signal emission. |
| Repeated errors in a tight render loop | Deduplicated and rate-limited without flooding signals or writing durable journal records. |
