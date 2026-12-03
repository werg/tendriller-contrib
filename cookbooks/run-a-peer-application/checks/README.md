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
hashes plus observed results. The scenario opens two native stores, distributes
epoch keys in X-Wing lockboxes authenticated by ML-DSA-65 operations, checks
full-width public keys and padded anonymous envelopes with ML-DSA mailbox tags, races
disconnected SQL claims, and merges the signed facts in both directions. It
checks the revised losing claim, exact retry, a `session.simulate()` dry run
that stores nothing, the rejected completion by the wrong signer, and the
chronological conversation.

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
projection.

The scenario needs a clean post-quantum Chronolog archive with scoped key groups
(`session.groups`, `chronolog/groups`). Devices expose one X-Wing `wrapKey`;
ML-DSA-65 public keys are 1,952 bytes and signatures are 3,309 bytes.
The runner never treats participant keys as 32-byte content hashes. X-Wing is
mandatory even when `minSuite` is omitted; the scenario names it explicitly and
checks the private-group epoch's explicit suite and original log scope through
ordinary group creation, unsealing and removal.

The [Tendriller development guide](https://github.com/werg/tendriller/blob/HEAD/docs/DEVELOPMENT.md)
documents the maintained host, browser, native transport and first-app gates.
Run those against the same archive graph to qualify RTC, relay, actual Worker
storage, publication and live failover. This cookbook's fact transfer is direct,
so its report covers replica behavior and native disk reopen.
