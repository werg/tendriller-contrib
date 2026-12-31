# Architecture Qualification & Evidence Report — 2026-12-31

This report records the December 2026 architecture qualification for Tendriller's unified page-log protocol (Protocol 10, `@chronolog/peer-session@0.22.0`), stateless Cloudflare Worker + R2 `LogService`, direct WebRTC peer mesh with Cloudflare Realtime TURN fallback, post-quantum key-group revocation, and browser storage boundaries.

It consolidates reproducible evidence for `werg/tendriller-contrib` issues `#14` (production route and fallback selection), `#15` (moved application work, remaining hosting/relay/storage costs, and CAS/R2 durability assumptions), and `#17` (device enrollment, browser storage resilience, key-group revocation, and negative transport checks), following [Evidence is a claim with a boundary](../../../guides/evidence.md).

> **Boundary statement:** Every measurement below is pinned to its exact artifact hash, environment, and load condition. Local packed-host (`workerd`/Miniflare), standalone Node `LogService`, and real-Chromium E2E runs are separated cleanly from live deployed read-only probes (`https://tendriller.dev` and `https://staging.tendriller.dev`) and from physical-network field checks (carrier CGNAT handovers, physical corporate proxies, and live Cloudflare account billing intervals) that cannot be synthesized on a single Linux workstation.

---

## 0. Pinned Artifacts, Live Deployments & Test Environment

Raw capture: [2026-12-31-live-deployments.json](evidence/2026-12-31-live-deployments.json)

### Live Deployed Services (Read-Only Probe, 2026-12-31T19:49:38Z)

| Environment | `coreRelease` | `sourceCommit` | `runtimeId` | `platformId` | `compositionId` | Readiness / `.well-known` | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `https://tendriller.dev` | `0.3.0-rc.17` | `e77e1c2c74bfb56434380d7b2332bdfc5eeec3e2` | `826660c56b4a…69fc` | `de21ec93318e…9a1e` | `f308d253d98a…81cb` | 192 ms / 62 ms | `mode: "open"`, creation & writes open |
| `https://staging.tendriller.dev` | `0.3.0-rc.17` | `e77e1c2c74bfb56434380d7b2332bdfc5eeec3e2` | `826660c56b4a…69fc` | `de21ec93318e…9a1e` | `f308d253d98a…81cb` | 475 ms / 50 ms | `mode: "open"`, creation & writes open |

### Clean `origin/main` Candidate Build Measured Locally

| Component | Exact Identity |
| --- | --- |
| `werg/tendriller` commit / tree | `f06b8e7086c3ff034b8e2d7aed0c452e5283a2e4` / `e86897c2d71f274b339bfe5a66eab964a1d3d87b` (clean detached worktree) |
| Core release / contract | `0.3.0-rc.17` / contract `3` |
| Runtime ID | `1d329dce1aece9f2ff0c6ebb6bb7d970c7c55d315aca8600720c7fba32c53285` |
| Composition ID | `671a91b3c0a9bf8cdad118fa891228e187767d96872e14c19cd3b6018f84e35a` |
| Chronolog source / `@chronolog/peer-session` | `c1e155dbfc492f7de3069bd58412d1176bd766ad` / `0.22.0` (`sha256: 658dde22…97f6`) |
| `tendriller-engine-0.3.0-rc.17.tgz` | `sha256: e6091e5e9a86622ca13be92ec9323fb129f03f2aecbb7d471784cdeebf8cc9d0` (7,756,402 B) |
| `tendriller-first-app-0.3.0-rc.17.tgz` | `sha256: b2a31432756f5a9e31c346ac2b9333ad6816c379b62852290e9cc0982efb0790` (28,000,729 B) |
| Runtimes | Node `v24.22.2` (OpenSSL `3.5.9`, Linux x64), Chromium `158.0.8127.18`, Workerd (Cloudflare Vitest plugin `1.13.2`) |

### Independent Packed Consumer Check (`@chronolog/peer-session@0.22.0`)

Raw capture: [2026-12-31-packed-peer-0.22.0.json](evidence/2026-12-31-packed-peer-0.22.0.json)

```sh
node cookbooks/run-a-peer-application/checks/run-packed.ts \
  --artifact @chronolog/peer-session@0.22.0 \
  --output /tmp/packed-peer-0.22.0
```

Passed on Node `24.22.2` against the published `@chronolog/peer-session@0.22.0` package:
- `logId`: `8eb51981697dae7e13ca5e1c5fa3e77798302117a956e0b3204350eb21f4ab8f`
- `stateRoot`: `9bd9f4507d5732a7fa4107ae4688f76707fb83a355ea109eaaf8d2882f376dd8`
- Verified assertions: `claimsConverged: true`, `exactSignedRetry: true`, `certifiedQuery: true` (including negative tamper rejection on both `shown:proof` and `shown:word`), `groupRemovalForwardSecret: true`, `reopened: true`.

---

## 1. Production Route & Fallback Qualification (`#14`)

### 1.1 Architectural Cutover Since November 2026

The November 16 thin-membership / detached-payload framing and the earlier legacy sync framing are both superseded in Protocol 10 (`@chronolog/peer-session@0.22.0`):

1. **One page-log protocol (`/_tendril/log/<method>`):** A stateless Cloudflare Worker executes `LogService` over conditional R2 manifests (`server/src/log-r2-store.ts`). Clients use 1-RTT `boot`, opaque cursor `pullAfter`, content-intrinsic Negentropy reconciliation, and `putContent`/`getContent`/`holdsContent`.
2. **One hibernatable signal WebSocket (`/_tendril/log/signals`):** Carries pushed change notices, authenticated live signals, and WebRTC rendezvous without HTTP polling.
3. **Always-on direct WebRTC page mesh (`openLogPage`):** Members dial neighbours directly over `RTCPeerConnection` (signalled over topic `rtc`), pushing facts, live signals, presence, media tracks, and `app:*` DataChannels directly between devices.
4. **One ICE policy (`POST /_tendril/peers/ice`):** Returns Cloudflare public STUN plus short-lived, owner-metered Cloudflare Realtime TURN credentials when configured and within plan quota; degrades cleanly to STUN-only with explicit `turnUnavailable.reason` when quota is exhausted or TURN is unconfigured.
5. **Zero finality-wait debt in normal paths:** `node scripts/bench/finality-guard.ts` reports **0 debt call sites** (down from 13 in mid-December; all 8 remaining `.finalized()` / `queryFinal` sites are explicitly opt-in).

### 1.2 Measured Route Performance

#### A. Real-Chromium Peer Mesh: Direct Links vs. Pull-Blocked Links-Only

Raw capture: [2026-12-31-mesh-direct.json](evidence/2026-12-31-mesh-direct.json)

Command:
```sh
node scripts/private-tmp.ts node scripts/bench/mesh.ts \
  --members 2,4 --writes 5 --signals 5 --idle-minutes 1 --active-minutes 1
```

> **Load disclosure:** This run ran on a busy shared 16-thread workstation (`loadAverageAtStart: [18.8, 14.9, 10.7]`, rising to `[53.1, 32.2, 18.2]` during the 2-member stage). Wall-clock times are therefore conservative loaded-machine observations; delivery counts, link formation, zero-miss guarantees, and request counts are load-independent.

| Metric | 2 Chromium Members | 4 Chromium Members |
| --- | ---: | ---: |
| Overlay links formed / expected (`min(8, N-1)`) | 1 / 1 (0 short, 2,717 ms) | 3 / 3 (0 short, 3,024 ms) |
| Write: local materialized median / p90 | 191 ms / 275.4 ms | 262 ms / 279.8 ms |
| Write: remote visible median / last-receiver p90 | 188 ms / 498.8 ms | 221 ms / 369.2 ms (0 missed / 15) |
| **Links-only (`/_tendril/log/pullAfter` blocked):** remote visible median / last-receiver p90 | **185 ms / 224.8 ms (0 missed / 5)** | **260 ms / 374.4 ms (0 missed / 15)** |
| Links-only `pullAfter` per write per receiver | **0** | **0.4** (6 blocked; 24 facts received over direct links) |
| Group signal latency median / p90 | **8 ms** / 66.4 ms (**5/5 via peer, 0 relay**) | **9 ms** / 20.2 ms (**15/15 via peer, 0 relay**) |
| Presence update latency median / p90 | **10 ms** / 20.4 ms (0 missed) | **17 ms** / 23.4 ms (0 missed) |

#### A2. Quiet-Machine Paired Direct WebRTC Mesh vs. Relay-Only Fallback (`--no-links`)

Raw captures: [2026-12-31-mesh-direct-quiet.json](evidence/2026-12-31-mesh-direct-quiet.json) and [2026-12-31-mesh-nolinks.json](evidence/2026-12-31-mesh-nolinks.json)

Commands (run serially on a quiet machine after initial load cleared, `loadavg` 0.9–6.7, 14–19 GiB free):
```sh
node scripts/private-tmp.ts node scripts/bench/mesh.ts \
  --members 2,4 --writes 5 --signals 5 --idle-minutes 1 --active-minutes 1 --no-links
node scripts/private-tmp.ts node scripts/bench/mesh.ts \
  --members 2,4 --writes 5 --signals 5 --idle-minutes 1 --active-minutes 1
```

| Metric | 2-Member Direct | 2-Member Relay-Only (`--no-links`) | 4-Member Direct | 4-Member Relay-Only (`--no-links`) |
| --- | ---: | ---: | ---: | ---: |
| Join `canAuthor` median | 1,867.2 ms | 1,757.4 ms | 3,234.2 ms | 2,125.9 ms |
| Overlay links formed / expected | **1 / 1 (1,529 ms)** | 0 / 1 (timeout) | **3 / 3 (1,284 ms)** | 0 / 3 (timeout) |
| Write → all members median (last receiver p90) | **40 ms (109.8 ms)** | 81 ms (175.6 ms) | **37 ms (41.0 ms)** | 171 ms (234.6 ms) |
| Pulls per write per receiver | **0** | 1.8 | **0** | 1.5 |
| Links-only (`pullAfter` blocked) median (missed) | **34 ms (0/5)** | null (5/5) | **31 ms (0/15)** | null (15/15) |
| Group signal median (peer / relay) | **2 ms (5/0)** | 25 ms (0/5) | **3 ms (15/0)** | 28 ms (0/15) |
| Presence update median | **4 ms** | 26 ms | **4 ms** | 32 ms |
| Steady-state idle req/member/min | 6 | 6.5 | **0** | 8.25 |
| Steady-state idle DO wakeups/min (model) | 1 | 1 | **0** | 1 |
| Steady-state idle USD/page-month (model) | **$0.8752** | $3.7630 | **$0.0000** | $3.9631 |
| Active USD/page-month (model) | **$1.6553** | $4.4033 | **$3.9303** | $5.1717 |

*Takeaway:* On a quiet machine, direct WebRTC overlay links cut 4-member write propagation latency by **4.6×** (37 ms vs. 171 ms), cut group-signal latency by **9.3–12.5×** (2–3 ms vs. 25–28 ms), reduce steady-state 4-member idle DO cost to **$0.00/page-month** (0 req/min, 0 wakeups vs. $3.96/page-month on relay-only), and cut 2-member active Cloudflare marginal hosting cost by **62%** ($1.66 vs. $4.40/page-month). When WebRTC is unavailable (`--no-links`), the single-WSS + R2 `LogService` fallback delivers 100% of writes (81–171 ms), signals (25–28 ms), and presence (26–32 ms) with 0 missed messages.

#### B. Direct DataChannel vs. Authenticated Signal Relay (E2EE Live Tunnel)

Raw capture: [2026-12-31-tunnel-bench.json](evidence/2026-12-31-tunnel-bench.json)

Command: `node scripts/bench/tunnel.ts --assert` (12 iterations, peak RSS `244.7 MiB`, 0 violations)

| Workload | Signal Relay (`v: 2`, ML-DSA-65 + AES-256-GCM) | Direct WebRTC DataChannel (`app:tunnel:*`) | Speedup |
| --- | ---: | ---: | ---: |
| Small GET (p50 / p95) | 18.67 ms / 30.74 ms | — | — |
| 64 KiB GET / POST (p50) | 66.44 ms / 70.02 ms | — | — |
| **256 KiB GET (p50 / throughput)** | **198.16 ms (1.26 MiB/s)** | **2.83 ms (88.34 MiB/s)** | **70.1x throughput** |
| **1 MiB GET (p50 / throughput)** | — | **7.01 ms (142.65 MiB/s)** | — |
| **WebSocket RTT (p50 / p95)** | **15.65 ms / 21.25 ms** | **0.15 ms / 0.25 ms** | **104x lower RTT** |

#### C. Persistent Standalone Log Service (Node HTTP Catch-up & Crypto Path)

Raw capture: [2026-12-31-log-service-bench.json](evidence/2026-12-31-log-service-bench.json)

Command: `node scripts/bench/log-service.ts --assert` (15 iterations, 26-member roster, peak RSS `404.89 MiB`, heap `126.16 MiB`, 0 budget violations)

| Operation | p50 | p95 | Max | Budget |
| --- | ---: | ---: | ---: | ---: |
| `createLog` (encrypted group genesis) | 123.70 ms | — | — | — |
| `admitPrincipal` x 25 members | 538.13 ms total (~21.5 ms/member) | — | — | — |
| 1-RTT `bootFromHost` + ML-KEM-768 unwrap | **91.24 ms** | **148.37 ms** | 193.42 ms | 250 ms |
| `syncWithHost` (2 ML-DSA-65 signed commands) | **30.18 ms** | **49.34 ms** | 50.03 ms | 250 ms |
| `pullAfter` (15 entries) | **4.88 ms** | **5.90 ms** | 7.21 ms | 100 ms |
| Content-intrinsic Negentropy reconcile | **17.70 ms** | **19.49 ms** | 19.53 ms | 150 ms |
| `rotateGroupEpoch` | **14.03 ms** | — | — | 500 ms |
| SQLite-CAS + `chronolog/rls` write | **11.93 ms** | **16.72 ms** | 18.93 ms | 250 ms |
| SQLite-CAS FTS5 query (15 docs) | **1.64 ms** | **1.93 ms** | 5.01 ms | 80 ms |
| Encrypted private release publish / route / open | 112.59 ms / 31.22 ms / 7.89 ms | — | — | 1500 / — / 500 ms |
| Declared group member revoke + epoch rotation | 23.63 ms | — | — | 1000 ms |

### 1.3 Root Causes & Resolution of the 8–12 s Staging First-Visit Regressions

The November 29 triage flagged 8.4–11.8 s staging first visits at `51eba63b` whose causes were not yet pinned. December profiling (`tendriller:docs/PERFORMANCE_FINDINGS.md`, Track Q) and subsequent PRs (`#261`, `#264`, `#269`, `#270`, `#275`, `#276`, `#277`) identified and addressed four distinct contributors:

1. **Cold WASM & un-preloaded runtime waterfalls:** On cold visits, `rights.wasm`, `state-tree`, and `ML-DSA-65` compiled serially after document fetch while R2 served uncached release assets. PRs `#261`, `#264`, `#270`, `#275`, and `#277` preloaded rights/state-tree/ML-DSA-65 before cold log creation, slimmed engine/shell bundles, enabled selective `assets.run_worker_first` static-asset bypass, and introduced signed first-draw pictures.
2. **Unlinkable WebRTC hello ping-pong storm (260 POSTs/member-min):** Previously, when WebRTC was blocked or unavailable, `LogPeerMesh#heardDial` answered every rendezvous `hello` without honoring `#holds`, saturating the Worker with ML-DSA signing and inflating writes to 7.8 s. Fixed in Chronolog (`48a973ba`) by hold-window throttling and in Tendriller by explicit tab-to-Worker `rtc: false` signaling (`scripts/test/open-retry.test.ts`: *"a tab without WebRTC tells its Worker so (`rtc: false`): the page session then opens no peer mesh"*, passed).
3. **Warm large-page refold & 30 s `BOOT_TIMEOUT` restart loop:** Reopening a 2,000-op page refolded all provisional facts and triggered `BOOT_TIMEOUT` restarts. Fixed by persisted local fold snapshots (`fs/<domain>`) and liveness-heartbeat boot watchdogs (`scripts/test/open-retry.test.ts`: *"the open watchdog gives up only on silence"*, passed).
4. **Rendezvous and pull fan-out overhead:** Moving signals onto the single hibernatable signal socket (`scripts/test/log-service-signals.test.ts`: *"signals travel over the Node signal socket only"*, 0 HTTP `relaySignalFrame` POSTs, passed) and deduplicating content uploads via `holdsContent` eliminated per-candidate HTTP signing overhead.

### 1.4 Selected Production Route & Fallback Hierarchy

| Priority | Route | Traffic Carried | Trigger / Fallback Condition | Verified Evidence |
| --- | --- | --- | --- | --- |
| **Primary (interactive)** | Direct WebRTC peer mesh (`STUN` via `POST /_tendril/peers/ice`) | Live fact push between online peers, group signals, presence, media tracks, `app:*` DataChannels | Always attempted when `RTCPeerConnection` is available | `2026-12-31-mesh-direct.json` (100% direct signals at 8–9 ms; 0 missed writes even with `pullAfter` blocked), `2026-12-31-tunnel-bench.json` (88–143 MiB/s) |
| **Primary (durable)** | Stateless Cloudflare Worker + R2 `LogService` (`/_tendril/log/*`) + single hibernatable WSS (`/_tendril/log/signals`) | Durable fact persistence, offline catch-up (`boot`, `pullAfter`, Negentropy), anchor finality, pushed change notices | Always active for durable storage and catch-up; requires 0 DO invocations for ordinary reads/writes | `2026-12-31-log-service-bench.json`, `server/test/notary-log.public.test.ts` (27/27), `server/test/log-service.public.test.ts` (24/24) |
| **Fallback 1 (restrictive NAT)** | Cloudflare Realtime TURN (short-lived credentials from `POST /_tendril/peers/ice`) | Relayed WebRTC mesh / media / DataChannels when direct UDP hole-punching fails | Automatic ICE relay candidate when owner plan has media quota; falls back to STUN-only (`turnUnavailable.reason`) on exhaustion without error | `server/test/realtime.public.test.ts` (13/13) |
| **Fallback 2 (UDP/WebRTC blocked)** | HTTPS + single hibernatable WSS (`/_tendril/log/signals`) | All facts, change notices, presence, and live signals; `rtc: false` suppresses mesh dialing | Automatic when `RTCPeerConnection` is absent or all ICE candidates fail; media reports unavailable (`Relay, no video`) | `scripts/test/open-retry.test.ts` (`rtc: false` verified), `scripts/test/log-service-signals.test.ts` (5/5), `scripts/test/tunnel-chaos.test.ts` (4/4) |

### 1.5 Explicitly Unqualified Physical-Network Cases

The single Linux workstation and local loopback harness **do not** qualify:
- Physical carrier CGNAT radio handovers (Wi-Fi <-> 5G) or mobile OS background suspension/wake.
- Physical corporate firewalls with deep packet inspection / TLS-intercepting proxies blocking WebSockets or non-443 UDP.
- Cross-region real-Internet RTT / packet-loss distributions on live `https://tendriller.dev`.

Reproducible Docker packet-fault (`NET_ADMIN` UDP block + `tc netem` 60 ms / 1% loss) and browser freeze/background/idle qualification lives in `tendriller:test/e2e/network-qualification/run.ts` (`tendriller:docs/NETWORK_QUALIFICATION.md`).

---

## 2. Moved Application Work, Hosting/Relay/Storage Costs & Durability (`#15`)

### 2.1 What Moved vs. What Remains on the Host

| Workload | Where It Runs Now | Host Cost Driver Removed / Remaining |
| --- | --- | --- |
| Application SQLite-CAS execution, RLS, FTS5, QuickJS reducer folds, query projections | **Client** (browser Worker + OPFS/IndexedDB, or native `tendril agent run` SQLite) | **Removed from host:** 0 host SQL rows or CPU per application query or local fold (`server/test/notary-log.public.test.ts`) |
| Offline authoring, signing (ML-DSA-65), encryption (AES-256-GCM / ML-KEM-768) | **Client** | **Removed from host:** local writes succeed with host unreachable (`test/e2e/offline-branches-and-removal.spec.ts`) |
| Live group signals, presence, media, `app:*` streams (when peers link) | **Direct WebRTC peer mesh** | **Removed from host:** 0 relay frames in `2026-12-31-mesh-direct.json` (20/20 group signals via peer) |
| Durable log storage & catch-up (`boot`, `submitEntries`, `pullAfter`, CAS) | **Stateless Cloudflare Worker + R2 `ObjectLog`** | **Remaining:** Worker requests + R2 Class A/B ops + R2 storage; **0 Durable Object invocations** for ordinary log RPCs |
| Ephemeral signal sockets, change-notice fan-out, debounced anchor alarm (`LogService.vote`) | **Page Durable Object (`Page`, hibernatable WS)** | **Remaining:** DO requests (inbound WS billed 20:1; outbound/pings free) + DO awake duration during push bursts |
| Account/page index, auth sessions, OAuth, quotas | **Cloudflare D1 (`ACCOUNTS`)** | **Remaining:** Bounded by cold-only router checks (`host-cost.public.test.ts`: 0 D1 reads on warm page route) and hourly `last_active_at` coalescing |
| Static runtime & brand assets | **Cloudflare Static Assets (`assets.run_worker_first` exclusion)** | **Removed from Worker/DO:** 0 Worker invocations and 0 DO calls for bundled runtime/brand assets (`page-cost.public.test.ts`) |
| Relayed WebRTC / group video (when direct fails or >mesh calls) | **Cloudflare Realtime TURN / SFU** | **Remaining:** Metered per-GB egress charged to page owner (`server/test/realtime.public.test.ts`) |

### 2.2 Measured Usage (Separated from Prices)

#### A. Workerd Host-Cost Regression Evidence (46/46 Tests Passed)

Raw capture: [2026-12-31-workerd-and-e2e-summary.json](evidence/2026-12-31-workerd-and-e2e-summary.json)

| Workerd Suite | Tests Passed | Verified Usage Invariants |
| --- | ---: | --- |
| `server/test/host-cost.public.test.ts` | 2 / 2 | Warm keyed & bare page routing performs **0 D1 reads**; warm HTML 304 and unchanged re-renders perform **0 R2 reads and 0 Cache API opens**; non-HTML 304 reads **0 bytes** |
| `server/test/page-cost.public.test.ts` | 17 / 17 | Authored page/API routes take **1 DO call**; public runtime & brand assets take **0 DO calls**; invalid hosts rejected with **0 DO calls**; guest/owner policy checks take **1 joined D1 read** |
| `server/test/asset-cache.public.test.ts` | 13 / 13 | Immutable R2 objects reused via named Cache API after 1 cold R2 GET; cold HEAD executes only R2 HEAD |
| `server/test/usage.public.test.ts` | 6 / 6 | Minute-bucket `last_access` coalescing; reference-set orphan cleanup (`NOT IN`) replaces correlated scan |
| `server/test/page-lifecycle.public.test.ts` | 8 / 8 | Auto-archive after 30 d idle; auto-delete archived host data oldest-first while over storage quota (leaving ~0-byte tombstones; pinned pages exempt) |

#### B. Active 2-Member Browser Mesh Usage Window (`2026-12-31-mesh-direct.json`)

Measured over a 60 s active window (2 Chromium members, 1 write + 1 signal per member-minute, push-aware `scripts/bench/cost-model.ts`):

| Meter | Measured 60 s Usage (2 members active) | Per Member-Minute | Extrapolated Active Page-Month (43,200 min) |
| --- | ---: | ---: | ---: |
| Worker HTTP requests | 10 (`2 submitEntries`, `8 pullAfter`) | 5.0 | 432,000 requests |
| Durable Object requests (socket push bursts) | 4 | 2.0 | 172,800 requests |
| Incoming WebSocket messages | 0 | 0 | 0 |
| Outgoing WebSocket pushes | 8 | 4.0 | 345,600 (billed $0) |
| Modelled DO wakeups / awake duration (10 s hibernate tail) | 2 wakeups / 20.36 s (33.9% awake) | — | 879,552 s = **112,583 GB-s** (at 128 MB) |
| Request bytes uploaded | 53,745 B | 26,873 B | ~2.32 GB/mo (ingress $0) |
| Held WebSockets per member | 2 (`log/signals` + `publication-ready`) | 2.0 | — |

> **Idle-window note:** The 60 s `idle` window in `2026-12-31-mesh-direct.json` immediately followed the write bursts and captured an asynchronous checkpoint publication (`2 publishCheckpoint`, `3 putContent`, `62 GET /_tendril/shared/roots/:hash` = 73 Worker requests, 1 DO wakeup, 10.66 s awake). A clean steady-state idle measurement requires waiting past checkpoint settlement and running on a quiet machine (see Section 4 serial commands).

> **Client & agent resource ceilings observed:** Standalone Node `LogService` + SQLite-CAS RLS/FTS5 + encrypted releases (`log-service-bench.json`): peak RSS **404.89 MiB**, JS heap **126.16 MiB**. E2EE tunnel (`tunnel-bench.json`): peak RSS **244.70 MiB**.

### 2.3 Dated Provider Prices (Verified 2026-12-31, Separated from Usage)

Source: Cloudflare Developer Documentation (`developers.cloudflare.com`), checked **2026-12-31**.

| Cloudflare Product & Meter | Free Allowance | Paid Plan Included ($5/mo base) | Marginal Overage Unit Price (2026-12-31) |
| --- | --- | --- | --- |
| **Workers requests** | 100,000 / day | 10,000,000 / month | **$0.30 / million** |
| **Workers CPU time** | 10 ms / invocation | 30,000,000 CPU-ms / month | **$0.02 / million CPU-ms** |
| **Durable Objects requests** (HTTP, RPC, alarms; WS in 20:1; WS out/ping free) | 100,000 / day | 1,000,000 / month | **$0.15 / million** |
| **Durable Objects duration** (128 MB = `0.128 GB`; hibernated idle = 0) | 13,000 GB-s / day | 400,000 GB-s / month | **$12.50 / million GB-s** |
| **R2 Standard storage** | 10 GB-month / month | 10 GB-month / month | **$0.015 / GB-month** on 2026-12-31 *(scheduled to rise to **$0.0185 / GB-month** on 2027-01-01 for new PAYG, 2027-03-15 for existing)* |
| **R2 Standard Class A ops** (`PUT`, `LIST`, conditional commit) | 1,000,000 / month | 1,000,000 / month | **$4.50 / million** |
| **R2 Standard Class B ops** (`GET`, `HEAD`) | 10,000,000 / month | 10,000,000 / month | **$0.36 / million** |
| **R2 data egress** | Unlimited | Unlimited | **$0.00 / GB** |
| **D1 rows read / written** | 5M / 100k per day | 25B / 50M per month | **$0.001 / million read**, **$1.00 / million written** |
| **D1 storage** | 5 GB total (500 MB/db) | 5 GB total | **$0.75 / GB-month** |
| **Realtime TURN egress** (STUN is free & unlimited) | 1,000 GB / month | 1,000 GB / month | **$0.05 / GB** |

### 2.4 Marginal Cost Calculation (2-Member Active Page, Continuous 24x7)

Applying the 2026-12-31 marginal unit prices (excluding monthly free inclusions) to the measured 2-member active window above (2 writes/min = 86,400 writes/month, 432,000 Worker requests/month):

1. **Worker requests:** `0.432 M × $0.30 = $0.1296 / month`
2. **Durable Object requests:** `0.1728 M × $0.15 = $0.0259 / month`
3. **Durable Object duration (hibernation model, 10 s tail):** `112,583 GB-s × ($12.50 / 1,000,000) = $1.4073 / month`
4. **Subtotal modelled compute (from `cost-model.ts`):** **$1.5628 / continuously-active page-month** (**90.0%** is DO awake duration from change-notice pushes, proving why keeping ordinary log reads/writes stateless on R2 and hibernating idle sockets is decisive).
5. **Estimated R2 operations (not yet emitted by front-Worker `Server-Timing`; derived from `ObjectLog` design):** Assuming 1 conditional manifest `PUT` + 1 inline pack `PUT` per `submitEntries` (2 Class A ops × 86,400 = 172,800 Class A ops/mo) and 1 manifest/page `GET` per `pullAfter` (345,600 Class B ops/mo):
   - Class A: `0.1728 M × $4.50 = $0.7776 / month`
   - Class B: `0.3456 M × $0.36 = $0.1244 / month`
   - Storage (e.g., 100 MB retained log + CAS): `0.1 GB × $0.015 = $0.0015 / month` (`$0.0019` at 2027 rate)
   - Egress: `$0.00`
6. **TURN relay egress:** `$0.00` on direct WebRTC links; if 100% of a 2.32 GB/mo sync/signal stream were forced through Realtime TURN above the 1,000 GB/mo free pool, marginal TURN cost would be `2.32 GB × $0.05 = $0.116 / month` (video calls dominate TURN/SFU billing, e.g., 30 min 720p ≈ 0.59 GB ≈ `$0.03` marginal).

> **Deployed-account boundary:** No live Cloudflare account billing export (D1 `meta.rows_read`, DO Metrics tab GB-s, or R2 bucket Class A/B totals for a dated UTC window on `tendriller.dev`) was extracted during this session. Those figures remain a deployment-operator check documented in `tendriller:docs/FREE_TIER.md#verify-the-deployed-result`.

### 2.5 CAS / R2 Durability & Replication Assumptions (Separate from Metadata Acceptance)

From `tendriller:server/src/log-r2-store.ts`, `tendriller:docs/LOCAL_FIRST.md`, and `tendriller:docs/PRICING.md`:

- **Atomic manifest commits:** Each page's log (`t/<tid>/`) uses `ObjectLog` (`@chronolog/peer-session/log-service`) with B-tree manifests, 12 KiB inline-fact packing, packed CAS chunks, a 4 KiB manifest Bloom filter, 16-way parallel CAS I/O, and conditional R2 manifest writes. Write contention returns `503 notary_busy` (client retries safely); hitting the plan byte cap returns `413 quota`.
- **Reader-grace garbage collection:** `sweepNotaryGarbage` retains superseded manifest snapshots through a read grace window; a failed CAS commit can never retire objects still reachable from the committed head.
- **Metadata acceptance vs. blob durability:** An anchor statement settles fact order and membership in the log; R2 provides durable single-region object storage for the host's copy, not an external cross-cloud backup. Default retention (`auto`) may prune historical bodies behind the previous finalized checkpoint (`HISTORY_PRUNED` resumes from the newest verified checkpoint while keeping unsent local writes); pages needing full immutable history set `tendril page retention <slug> all`.
- **Peer-backed host recovery (verified E2E):** Because every admitted device and running `tendril agent run` holds a full verified local copy, deleting the host's DO tables and R2 prefix (`host_data_deleted`, ~0 host bytes retained) is non-destructive. `test/e2e/page-restore.spec.ts` (passed in 86.3 s) verified archiving a page, deleting all host data (`bytes: 0`), restoring files via `tendril page restore`, re-seeding the complete verified log from the owner's browser, resuming live agent writes, and syncing a brand-new browser cleanly.

---

## 3. Enrollment, Browser Storage, PQ Key-Group Privacy & Negative Transport Tests (`#17`)

Raw capture: [2026-12-31-workerd-and-e2e-summary.json](evidence/2026-12-31-workerd-and-e2e-summary.json)

### 3.1 Real Device Enrollment, Membership & Removal (`5/5` Workerd + `6/6` Chromium E2E)

| Verification Suite | Result | What It Proves |
| --- | --- | --- |
| `server/test/member-removal.public.test.ts` (workerd) | **5 / 5 passed** | Removed person stays excluded across every browser, device, named grant, guest link, org group, and team membership until an admin/owner calls `letBackIn`; unseen devices and pre-issued 10-minute attestations are rejected; role demotion applies across all devices; non-owner moderators cannot ban/remove an owner (`OUTRANKED`) |
| `test/e2e/offline-branches-and-removal.spec.ts` (Chromium) | **2 / 2 passed** | Offline desktop authoring + concurrent 390 px mobile authoring converge across browsers, agent, and reload; restricted hidden `P~supervisor/` branch returns `404` to unauthorized collaborators; UI device removal rotates keys so post-removal secret notes never reach the removed device |
| `test/e2e/page-restore.spec.ts` (Chromium) | **1 / 1 passed** | Full lifecycle through archive -> `delete_host_data` (`bytes: 0`) -> `tendril page restore` -> owner browser re-seed -> fresh browser catch-up |

### 3.2 Browser Storage Quota, Eviction & Removal Wipe Boundaries

| Suite | Result | Verified Behaviour |
| --- | --- | --- |
| `runtime/test/local-copy.test.ts` (Node) | **11 / 11 passed** | Ambiguous removal never wipes; confirmed on-log removal (`selfRemoved: true`) synchronously sets `tendril.local.closed`, coordinates all sibling tabs over `tendril-local` BroadcastChannel, blocks late writes to `localStorage`/`sessionStorage`/`indexedDB`/`Worker`/`caches`, wipes `chronolog-*` DBs and Service Workers, and writes `tendril:local-removed`. Sign-out keeps local copy unless "Sign out and remove" is chosen. Persistence (`navigator.storage.persist()`) is requested on install or undelivered offline writes, never blindly at boot |
| `scripts/test/page-storage.test.ts` (Node) | **6 / 6 passed** | After close starts, view-store drafts, retained ops, `pagehide` flushes, and dev telemetry perform 0 writes; broken/throwing browser storage falls back safely after close |
| `scripts/test/open-retry.test.ts` & `opening-watch.test.ts` (Node) | **10 / 10 passed** | `QuotaExceededError` and `OWNER_STORAGE_UNSUPPORTED` are treated as non-transient local storage errors (never looped silently as transient network retries, never silently inventing a fresh history); `BOOT_TIMEOUT` triggers only on Worker silence |

**Honest gaps recorded:**
1. As documented in `tendriller:docs/LOCAL_FIRST.md#durable-storage`, the runtime's `"Keep this page's data on this device?"` persistence prompt reads `delivery.pending`, which the page-log owner does not serve yet (the installed-app persistence trigger works).
2. Automated tests verify `QuotaExceededError` classification and offline/reload recovery, but an end-to-end Chromium OPFS/IndexedDB hard-quota exhaustion & external clear-site-data test against live OAuth accounts on `tendriller.dev` has not yet been recorded.

### 3.3 Post-Quantum ML-KEM-768 Key-Group Rotation & Revocation

| Suite | Result | Verified Confidentiality & Forward Secrecy |
| --- | --- | --- |
| `test/e2e/browser-storage-chaos.spec.ts` (real Chromium) | **1 / 1 passed** (7.8 s) | Alice admits Bob and Carol in epoch 1; Bob goes offline and writes 3 epoch-1 notes; Alice removes Carol and rotates to epoch 2 (sealing ML-KEM-768 lockboxes only to Alice and Bob) and writes 3 notes; Bob reconnects, automatically rewraps all 3 offline notes to epoch 2 (`rewrapped === 3`), and converges with Alice on all 6 notes. Removed Carol gets `LOG_PRIVATE` on boot, pushes `0` writes, and reads `0` of the 6 epoch-2 notes |
| `test/e2e/declared-groups-and-privacy.spec.ts` (real Chromium) | **2 / 2 passed** | `agents: false` personal group stays unreadable to collaborator and agent while shared memories converge; `--publication encrypted` verifies zero-leak public shell, multi-browser confidential `#~branch` switching, reload, and post-removal key rotation |
| `scripts/test/groups-and-releases-chaos.test.ts` (Node) | **1 / 1 passed** | Seeded chaos across `default`, `team`, and `vault` (`agents: false`) groups + confidential encrypted releases (`privatePub.publish`/`route`/`open`): verifies host store blindness (`host.serviceStore.holds(secret) === false` for all plaintext payloads and confidential branch names), dynamic member removal blocks post-rotation decryption, and cold-joining second owner device decrypts all authorized groups |
| `scripts/test/multitab-epoch-rewrap.test.ts` (Node) | **1 / 1 passed** | Offline owner devices and collaborator rewrap across epoch rotation preserving exact `opId`s while removed member writes are dropped |
| `scripts/test/sql-rls-chaos.test.ts` (Node) | **1 / 1 passed** | Multi-peer SQLite-CAS + `chronolog/rls` + FTS5 storm enforces write guards and converges bit-identically |

### 3.4 Transport Negative Tests (Replay, Expiry, Forgery, Reorder, Fuzzing)

| Suite | Result | Negative Conditions Verified |
| --- | --- | --- |
| `server/test/log-service.public.test.ts` (workerd) | **24 / 24 passed** | Duplicate signal frame rejected with `SIGNAL_REQUEST_REPLAYED` (300 s replay guard); outsider, cross-log, and revoked-member frames rejected with `SIGNAL_UNAUTHORIZED` / `SIGNAL_AUTHOR_UNKNOWN`; removed listener's WebSocket closed with `4003` before next push |
| `server/test/notary-log.public.test.ts` (workerd) | **27 / 27 passed** | Replayed signal frame rejected before delivery; member removed through Worker is refused immediately on open DO signal socket even when Worker-to-DO push notifications return `503` (DO re-reads committed D1 `authority_mark`) |
| `server/test/log-service-chaos.public.test.ts` (workerd) | **2 / 2 passed** | 41 adversarial malformed JSON, wire-tag, invalid hex, `__proto__` pollution, bogus RPC method, and spoofed `openLog` payloads return `< 500` (zero HTTP 500s, zero corruption); cold DO wake reproduces identical boot state |
| `scripts/test/log-service-signals.test.ts` (Node) | **5 / 5 passed** | Missing `Sec-WebSocket-Protocol` refused; unsigned watch closed `1008`; bystander signal socket receives **0** device-addressed frames on the wire in both catch-up and live traffic; removed listener closed `4003 Signal access revoked` |
| `scripts/test/tunnel-chaos.test.ts` (Node) | **4 / 4 passed** | Heavy chunk reordering (up to 35 ms jitter), 18% duplicates, 10% `SIGNAL_BACKPRESSURE`, 48-req / 20-WS overload shedding, hanging 504, oversized 502, crashing dev server, live page-log revocation (`4403` WS / `403` HTTP), and 120 hostile/OOM frames with zero leaked slots |
| `scripts/test/signal-request.test.ts` (Node) | **17 / 17 passed** | Missing middle fragments, `SIGNAL_SEND_TIMEOUT` retry, `SIGNAL_TOO_LARGE` rejection, expiry isolation across generations, bounded pending/assembly caps, broadcast ID reuse isolation |

> **Note on "anonymous mailbox-tag forgery":** The November 2026 anonymous blind-mailbox tag design was superseded by authenticated device-signed `LogService` requests (`signHostRequest`, ML-DSA-65) and verified signal watches (`authorizeSignalWatch`). Forged or unsigned watches are closed with `1008`, unauthorized/outsider frames are rejected with `SIGNAL_UNAUTHORIZED`, and directed frames never appear on bystander sockets.

---

## 4. Reproducible Serial Commands for Remaining Quiet-Machine & Live-Account Checks

The November 16 pre-release P2P roadmap tracking issues (`#14`, `#15`, `#17`) are largely satisfied or superseded by the Protocol 10 stateless R2 `LogService` + WebRTC mesh architecture verified above. The following narrow residual items remain outside what a single loaded Linux workstation can run without live OAuth credentials or physical remote networks:

### A. Quiet-Machine Serial Benchmarks (Run One at a Time on `werg/tendriller`)

```sh
# 1. Relay-only fallback mesh cost & write latency (verifies rtc:false / no-links quiet idle)
node scripts/private-tmp.ts node scripts/bench/mesh.ts \
  --members 2,6 --writes 5 --signals 5 --idle-minutes 2 --active-minutes 2 \
  --no-links --out .results/mesh-nolinks.json

# 2. Quiet-machine direct mesh (steady-state idle + active at 2, 6 members)
node scripts/private-tmp.ts node scripts/bench/mesh.ts \
  --members 2,6 --writes 5 --signals 5 --idle-minutes 2 --active-minutes 2 \
  --out .results/mesh-direct-quiet.json

# 3. Core cold / warm / converge / agent / cold-agent load & memory benchmark + gate
node scripts/private-tmp.ts node scripts/bench/run.ts \
  --scenarios cold,warm,converge,agent,cold-agent --runs 5 --ops 10 \
  --out .results/bench-core.json
node scripts/private-tmp.ts node scripts/bench/gate.ts .results/bench-core.json

# 4. Seeded multi-browser chaos presets (membership & network)
node scripts/private-tmp.ts node scripts/test-chaos.ts \
  --preset membership --seed 20261231 --steps 60 --report .results/chaos-membership.json
node scripts/private-tmp.ts node scripts/test-chaos.ts \
  --preset network --seed 20261231 --steps 60 --report .results/chaos-network.json

# 5. Docker packet-fault lab (real UDP block + tc netem 60ms / 1% loss + freeze/background/idle)
docker build -t tendriller-network-lab:playwright-1.65 test/e2e/network-qualification
node test/e2e/network-qualification/run.ts --output /tmp/tendriller-netlab-probe
```

### B. Live Deployed OAuth, Physical Network & Cloudflare Billing Checks

1. **Live deployed OAuth qualification:** Run `node scripts/review/qualify-live.ts --access <private-oauth-json> --config server/wrangler.staging.jsonc --output <dir>` against `https://staging.tendriller.dev` with real OAuth accounts (plus a browser clear-site-data / OPFS quota-full recovery check).
2. **Deployed Cloudflare billing interval:** Export a dated UTC interval from the Cloudflare Dashboard (**Workers**, **Durable Objects (`Page` vs `AgentRoom`)**, **D1 Row Metrics**, **R2 Class A/B & Storage**, **Realtime TURN Analytics**) while executing a fixed paired workload on staging.
3. **Physical-network field matrix:** Exercise one staging page across physical home Wi-Fi, mobile carrier hotspot (Wi-Fi <-> 5G handover), and a restrictive corporate firewall, recording `attachment.rtc.ice()` candidate types, warm direct-link continuity while host is blocked, and cold-visit TTFB / `dataRendered`.
