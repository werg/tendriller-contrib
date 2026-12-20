# Sensing checks

## Deterministic gate

From the collection root:

```sh
npm run build
npm run check
```

The five sensor cookbooks' checks exercise the copied page modules directly.
The import check also imports every sensor snippet without browser globals,
establishing that import alone acquires no resource. Fixtures control chooser
grants, clocks, visibility, track endings, packet chunks and content writes.

Covered cases include filtered capability gating and bounded diagnostic sharing;
one-shot/watch location freshness, accuracy, hysteresis and producer coalescing;
iOS motion permission timing and refractory detection; Serial/Bluetooth framing,
late connection shutdown and reader locks; trusted screen/audio capture, time and
byte caps, no auto-capture from an agent request, local review, exact 64 KiB
staging, discarded work, uncertain sends and explicit retention. Card-handler
fixtures also check that late capability discovery cannot reopen sending or
discarded reviews and that correcting a response cannot reenable denied inputs.

## Retention callback and cleanup

A page may opt into the card's retention checkbox by passing
`retainEvidence(response)`. Implement it using the app's actual declared command:

```js
async function retainEvidence(response) {
  const operation = await session.command('retainEvidence', response, {
    operationId: response.operationId,
  });
  const result = await operation.materialized({ signal: AbortSignal.timeout(15000) });
  if (result.outcome !== 'accepted') {
    throw Error('Inspect the original operation; retention was not confirmed.');
  }
}
```

Adapt the command schema and guard to the frozen original task/question revision.
A rejected or uncertain attempt keeps its operation identity. Reading the content
reference separately establishes available bytes; a provisional accepted outcome
alone does not imply another device retained a permanent copy, and an earlier
arriving operation can still revise it.

Unsent draft bytes stay in memory. The current session's upload `discard()` and
local `content.discard(reference)` enable explicit transient cleanup. After dispatch, do not discard
until the receiver confirms it read the bytes. Local discard does not retract
copies held by other peers.

## Qualification limits

The fixtures replace the browser, the device and the page log. Screen choosers,
iOS motion permission UI, Bluetooth, Serial hardware, accuracy under movement,
background policies, encrypted content transfer between peers and practical
usability still need deliberate testing on each supported device. The page log
service, network topology, host deployment and production credentials are
outside this gate; the [common peer gate](../../run-a-peer-application/checks/README.md)
covers content transfer between log-service peers.
