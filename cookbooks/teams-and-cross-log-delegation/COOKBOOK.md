---
id: teams-and-cross-log-delegation
title: First-class Teams, directory-tree URLs, and 2-hop cross-log authority delegation
summary: Model a Team as a sovereign Team Home Tendril independent of any personal email, route pages cleanly under /@team/<path> and /templates/<name> while preserving browser origin isolation, and delegate blanket, qualified, or custom team access via 2-hop Personal Home <-> Team Home authority chains.
group: Coordinate participants
tags: ["teams", "authority", "delegation", "directory-urls", "cross-log", "paranoid", "multisig"]
choices: ["Team-owned pages (owner_team_id) or single-account personal ownership", "Blanket team access (audiences: 'any'), qualified allowlists, or team-custom reducer predicates", "1-hop direct device grants or 2-hop Personal Home <-> Team Home delegation"]
capabilities: ["Chronolog application session", "Cross-log Team Authority delegation"]
evidence: exercised
related: ["upstream-templates-and-cross-log-updates", "coordinate-participants", "boot-and-reconnect-private-pages"]
sources: ["tendriller:docs/design/TEAMS_AND_AUTHORITY_DELEGATION.md", "tendriller:server/src/teams.ts", "tendriller:session/team-authority.mjs", "chronolog:packages/peer-session/src/team-authority.ts"]
---

# First-Class Teams, Directory-Tree URLs, & Cross-Log Authority Delegation

## When to use this pattern

Use this when a group of people (with or without a GitHub Organization or Google Workspace domain) wants shared governance, directory URLs, and revocable cross-Tendril access without tying ownership to a single individual's email address:

- **Team Home Tendril as root primitive:** Each Team gets a canonical encrypted Team Home (`scope: "team:<slug>"`), team-owned subsidiary pages (`owner_team_id`), last-admin protection, and an optional external org sync connector.
- **Directory-tree URLs with strict browser origin isolation:** Interactive visits to `/@<team>`, `/@<team>/<path>`, and `/templates/<name>` 302-redirect to each Tendril's isolated origin (`<id>.tendriller.site`) so IndexedDB, Service Workers, and WebCrypto keys never share an origin across apps. Public `openRead` release descriptors (`/_tendril/upstream/release`) and immutable assets proxy cleanly with `Access-Control-Allow-Origin: *`.
- **2-hop Personal Home ↔ Team Home delegation:** Team M-of-N controllers grant capabilities to a teammate's Personal Home `logId` (`subject: { kind: 'home-log', delegateLogId }`); the teammate authorizes their own phones and laptops on their Personal Home. Adding a phone needs zero team admin approvals, while revoking the teammate on Team Home invalidates **every** device they own across **every** subsidiary Tendril in one op.

## 1. Create a Team & mount subsidiary pages

```sh
# From Home UI: Account & billing -> Teams -> + Create a team (zero GitHub/Google org required)
# Or via authenticated API:
POST /api/teams        { "slug": "acme-studio", "name": "Acme Studio" }
POST /api/teams/acme-studio/members   { "email": "bob@acme.test", "role": "admin" }
POST /api/teams/acme-studio/transfer  { "pageId": "<12-char-id>", "path": "roadmap" }
# -> Live directory route: https://tendriller.dev/@acme-studio/roadmap
```

## 2. Verify 2-hop Team Authority on a subsidiary Tendril

```js
import { createTeamAuthorityBridge } from '@tendriller/core/team-authority';

const bridge = createTeamAuthorityBridge(session, {
  teamLogId: pinnedTeamHomeLogId,
  targetLogId: session.logId,
  teamHomeUrl: 'https://tendriller.dev/@acme-studio',
  paranoid: Boolean(admissionState?.paranoid),
  rules: [
    { sourceTeamLogId: pinnedTeamHomeLogId, capability: 'team:member', reader: true, writer: true },
    { sourceTeamLogId: pinnedTeamHomeLogId, capability: 'team:admin', reader: true, writer: true, publisher: true, administrator: true },
  ],
  evaluatePredicate: async (predicate, ctx) => {
    // Optional: verify team-custom SQL/JS policy disclosures against the Team Home log
    return evaluateTeamPolicy(predicate, ctx);
  },
});

const { verification, access } = await bridge.verifyMemberChain(chain, {
  devicePublicKey: candidatePublicKey,
  nowMs: Date.now(),
});
```

## 3. Security & Paranoid Mode guarantees

- **Zero host trust:** The host only routes directory URLs and (for non-Paranoid pages) delivers untrusted wake-up hints. All M-of-N ML-DSA-65 controller endorsements, revocations, `expiresAtMs` bounds, audience allowlists, and 2-hop chains are verified cryptographically by peers.
- **Paranoid isolation:** Paranoid pages strictly reject host watches/pushes (`403 paranoid_mode_no_host_watches`) and run `createTeamAuthorityBridge` in direct client `poll` mode.
- **Private pages never get wildcard CORS:** Only unauthenticated `openRead` templates emit `Access-Control-Allow-Origin: *` on `_tendril/upstream/release`, `_publications/*`, and `_tendril/cas/*`.
