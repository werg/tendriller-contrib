# Check the packed peer application

Install the exact clean Chronolog session archive into a fresh consumer directory
and run the cookbook. Supply the SDK archive from the same Tendriller composition
to check the public collaboration module in that directory too.

```sh
npm run test:packed-peer -- \
  --artifact /exact/chronolog-peer-session.tgz \
  --sdk /exact/tendriller-sdk.tgz \
  --output /new/peer-check
```

The runner checks the archive's `provenance.json` and file digests and installs with lifecycle
scripts disabled. The report records the archive, fixture and dependency-lock
hashes plus observed results. The scenario opens two native stores, checks the
ML-DSA-65 signer/signature and X-Wing recipient sizes, distributes
epoch keys in signed X-Wing lockboxes, checks ML-DSA-65 mailbox proofs and padded anonymous envelopes, races
disconnected SQL claims, and merges the signed facts in both directions. It
checks the revised losing claim, byte-for-byte retention of the encrypted
signed intent on retry, a `session.simulate()` dry run
that stores nothing, the rejected completion by the wrong signer, and the
chronological conversation.

Negative checks reject a signing seed paired with another valid identity,
incorrect seed sizes, noncanonical/classical-sized identities, an X-Wing box
opened by the wrong recipient, a classical-sized recipient, and mutated or
classical-sized operation signatures. Observation-request tests separately
reject recipients and authenticated authors that differ after the first
32 bytes, so a shared key prefix cannot stand in for the complete identity.

The scenario then schedules `member-quorum` history admission
(`{ threshold: 1 }`, so one administrator signature closes a control range) and
signs a checkpoint with `session.admission.createCheckpoint()`. This private
log's checkpoint does not finalize encrypted application operations. A late
disconnected encrypted operation remains accepted after merge, even when its
timestamp precedes the public control frontier. Its signed intent stays
inspectable, and `equivocations()` stays empty. The blind control replay reaches
the same `closedThroughMs`.

Finally the scenario creates an envelope key group bound to a new topic and a
private group in a `chronolog/groups` `privateGroups` registry. The second
replica sees the topic's group binding but holds no key for it, and `$keys`
does not name the topic. It unseals a group box sealed before its removal but
not one sealed after. Both replicas report identical `public` and `default`
partition roots. The original signer then reopens offline with the same
projection and identical X-Wing recipient key.

The scenario needs a clean post-quantum Chronolog archive with scoped key groups
(`session.groups`, `chronolog/groups`). Devices expose one X-Wing `wrapKey`;
ML-DSA-65 public keys are 1,952 bytes and signatures are 3,309 bytes.
The runner never treats participant keys as 32-byte content hashes. X-Wing is
mandatory even when `minSuite` is omitted; the scenario exercises that default and
checks the private-group epoch's explicit suite and original log scope through
ordinary group creation, unsealing and removal.

The collection's `npm run check` does not run this archive integration scenario.
Record a fresh exact-artifact report before claiming it passed for the new
cryptographic format. Earlier reports and size/performance figures do not
qualify the revised signer and recipient encodings.

## Qualified native composition, 3 December 2026

The [recorded packed-consumer result](qualification-2026-12-03.json) passed on
Node 24.22.3, Linux x64, from cookbook source
`a28483b62fbb26c6878a91521b76f116dde9e794`. Both supplied packages were built
from clean sources with `dirty: false`:

| Package | Source commit | Archive SHA-256 |
| --- | --- | --- |
| Chronolog peer session | `61d2a953ca6bc41aeb61cff872a6a0eb7f3d22c5` | `edd9a8b35e3222ffbeb7839364934add8bddea6805f0cfa3075520ce6547910d` |
| Tendriller SDK | `84f047c7674fc9be2f2900e83fef4dfd8ca1e922` | `c8845c6adff6638ea872b938ba585457b679f0e10104763f81bf53b570dc37d1` |

The SDK hash and source were checked against Tendriller's clean
`dist/provenance.json`. The report records the installed dependency lock and
exact fixture hashes. It covers the PQ identity and envelope checks above,
private SQL convergence, exact retry, group removal, native reopen and the
public SDK collaboration scenario. It does not qualify the device-registry ZK
proof, browser/Worker execution, network transports or deployment.

The [Tendriller development guide](https://github.com/werg/tendriller/blob/HEAD/docs/DEVELOPMENT.md)
documents the maintained host, browser, native transport and first-app gates.
Run those against the same archive graph to qualify RTC, relay, actual Worker
storage, publication and live failover. This cookbook's fact transfer is direct,
so its report covers replica behavior and native disk reopen.
