# Cloud Agents deterministic checks

`npm test` runs `cloud-agent-client.test.mjs` locally with fake fetch fixtures.

## What this establishes

- `validateCloudHandle` accepts descriptive lowercase handles and rejects
  reserved generic placeholders (`agent`, `default`, `personal-agent`, etc.).
- `validateHttpsBaseUrl` enforces HTTPS and blocks loopback, RFC1918,
  link-local, IPv6 loopback, and `.internal` / `.local` SSRF targets.
- `buildAttachmentPayload` defaults to least-privilege capabilities
  (`publish: false`, `createPages: false`) and validates `triggerPolicy`.
- `createCloudAgentClient` degrades cleanly offline and in `paranoid_mode`,
  routes to `/_tendril/agents/cloud/:handle`, reconciles `409 request_pending`
  turns with the original `requestId`, and surfaces `409 request_conflict`.

## What requires a live host check

AES-256-GCM BYOK key sealing/unsealing, Durable Object SQLite transcript
persistence via `@earendil-works/pi-durable`, cross-tendril DO-to-DO tool RPC,
monthly hosted turn metering, daily turn caps, and live Paranoid refusal are
verified in core's `server/test/cloud-agent.public.test.ts`.
