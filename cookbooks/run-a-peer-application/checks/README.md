# Check the packed peer application

Install the exact clean Chronolog session archive into a fresh consumer directory
and run the cookbook. Supply the SDK archive from the same Tendriller composition
to check the public collaboration module in that directory too. Add the matching
kit archive to execute all five official template domains with the installed
packages. Release qualification also requires their matching build composition
file; the runner binds each supplied archive hash and package source to it. Run
release qualification from a clean Contrib Git checkout, with `--output` outside
that checkout. The report records its actual implementation commit and tree, and
checks every tested fixture and qualification-policy file against that commit's
tracked bytes. A source label or clean upstream archive cannot substitute for
this evidence.

```sh
npm run test:packed-peer -- \
  --artifact /exact/chronolog-peer-session.tgz \
  --sdk /exact/tendriller-sdk.tgz \
  --kit /exact/tendriller-kit.tgz \
  --composition /exact/dist/provenance.json \
  --output /new/peer-check
```

For local implementation work, add `--development`. This accepts a dirty
Chronolog archive while still checking every file digest and records
`qualified: false`, the source state, archive hashes and exact fixture hashes.
Development reports never qualify a release. Development can also run from a
dirty Contrib checkout; its observed source state remains explicit. The default
gate requires a clean Contrib checkout, a clean Chronolog archive and, when Tendriller packages are supplied, a clean matching
Tendriller composition. `--composition` is optional only for development runs.

The template scenario checks reviewed inventory transfers and side-effect-free
simulation, decision status transitions, valid habit check-ins, fixed shared and
personal knowledge routes, and retained call transcripts. It submits malformed
commands directly to the pinned programs to confirm that host validation cannot
be bypassed. All template commands and queries use declarative fixed routes.

The runner checks the archive's `provenance.json` and file digests and installs with lifecycle
scripts disabled. The report records the actual Node/OpenSSL versions and platform,
archive, fixture, qualification-policy, composition and dependency-lock hashes,
plus observed results. The `contrib` record binds the tested implementation
commit, tree and repository-relative payload hashes. The runner verifies that
its checkout and copied inputs stay unchanged throughout the run. Composition metadata is checked
against the observed build record; it is not an independent reproducible-build
proof. The scenario opens two native stores, checks the
ML-DSA-65 signer/signature and ML-KEM-768 recipient sizes, distributes
epoch keys in signed ML-KEM-768 lockboxes, checks ML-DSA-65 mailbox proofs and padded anonymous envelopes, races
disconnected SQL claims, and merges the signed facts in both directions. It
checks the revised losing claim, byte-for-byte retention of the encrypted
signed intent on retry, a `session.simulate()` dry run
that stores nothing, the rejected completion by the wrong signer, and the
chronological conversation.

Negative checks reject a signing seed paired with another valid identity,
incorrect seed sizes, noncanonical/classical-sized identities, an ML-KEM-768 box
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
projection and identical ML-KEM-768 recipient key.

The scenario needs a clean post-quantum Chronolog archive with scoped key groups
(`session.groups`, `chronolog/groups`). Devices expose one ML-KEM-768 `wrapKey`;
ML-DSA-65 public keys are 1,952 bytes and signatures are 3,309 bytes.
The runner never treats participant keys as 32-byte content hashes. ML-KEM-768 is
mandatory even when `minSuite` is omitted; the scenario exercises that default and
checks the private-group epoch's explicit suite and original log scope through
ordinary group creation, unsealing and removal.

When retaining reports in this repository, first commit the implementation and
final upstream pins, then qualify that clean commit. Keep every runtime's report
outside the checkout until all runs finish. Add the reports and their explanation
in a separate follow-up commit. Build the final distribution from that clean
follow-up commit and compare its fixture and policy payload hashes with
`report.contrib.files`. Record both the tested implementation commit and final
reports-only distribution commit; the report must not relabel an uncommitted
implementation as the previous clean source.

The collection's `npm run check` does not run this archive integration scenario.
Record a fresh exact-artifact report before claiming it passed for the new
cryptographic format. Earlier reports and size/performance figures do not
qualify the revised signer and recipient encodings.

## Qualified native composition, 3 December 2026

The [recorded packed-consumer result](qualification-2026-12-03.json) passed on
Node 24.22.3, Linux x64, from cookbook source
`06974630ff33455ad53259ec513197bfe3eeb403`. Both supplied packages were built
from clean sources with `dirty: false`:

| Package | Source commit | Archive SHA-256 |
| --- | --- | --- |
| Chronolog peer session | `d8a56067340247082e3fa8eb17c5b1f4e75e20e8` | `d78f54a95d55e9d47abc39b40198d17b01bf8bbd7664858ee7bfa14a2b6a4d27` |
| Tendriller SDK | `81aa8f7e754d7d53899b34fdf0f95ee354ec26f8` | `cdfcb9ecab9224e118eeda13fcb2fca1b25cfb9b5355a5e93bd4f5838637c1d1` |

The SDK hash and source were checked against Tendriller's clean
`dist/provenance.json`. The report records the installed dependency lock and
exact fixture hashes. It covers the PQ identity and envelope checks above,
private SQL convergence, exact retry, group removal, native reopen and the
public SDK collaboration scenario. It does not qualify the sequence ZK
proof profiles, browser/Worker execution, network transports or deployment.

The [Tendriller development guide](https://github.com/werg/tendriller/blob/HEAD/docs/DEVELOPMENT.md)
documents the maintained host, browser, native transport and first-app gates.
Run those against the same archive graph to qualify RTC, relay, actual Worker
storage, publication and live failover. This cookbook's fact transfer is direct,
so its report covers replica behavior and native disk reopen.
