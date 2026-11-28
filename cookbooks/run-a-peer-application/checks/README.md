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

The runner checks package provenance and file digests and installs with lifecycle
scripts disabled. The report records the archive, fixture and dependency-lock
hashes plus observed results. The scenario opens two native stores, distributes
epoch keys in signed X-Wing lockboxes, checks padded anonymous envelopes, races
disconnected SQL claims, and merges the signed facts in both directions. It
checks the revised losing claim, exact retry, a `session.simulate()` dry run
that stores nothing, the rejected completion by the wrong signer, and the
chronological conversation.

The scenario then schedules `member-quorum` history admission
(`{ threshold: 1 }`, so one administrator signature closes a range) and signs a
checkpoint with `session.admission.createCheckpoint()`. An op before the closed
frontier reports `finalized`. A disconnected op backdated behind it reports
`excluded` on both replicas after merge. Its signed intent stays inspectable,
and `equivocations()` stays empty. The blind control replay reaches the same
`closedThroughMs`.

Finally the scenario creates an envelope key group bound to a new topic and a
private group in a `chronolog/groups` `privateGroups` registry. The second
replica sees the topic's group binding but holds no key for it, and `$keys`
does not name the topic. It unseals a group box sealed before its removal but
not one sealed after. Both replicas report identical `public` and `default`
partition roots. The original signer then reopens offline with the same
projection.

The scenario needs a Chronolog archive with key groups (`session.groups`,
`chronolog/groups`). That means commit `018a7ae` or later. Earlier archives
such as `115ddc0b` fail at genesis because they lack `chronolog/groups`. Private
groups on a log whose default group sets `minSuite: 'hpke-xwing-aes256gcm'` are
rejected with `suite_below_minimum` as of `a424c63`. The private-group epoch
header omits its suite, so the registry assumes X25519. The check keeps the
X-Wing floor and will fail at that step until Chronolog records the suite.

The [Tendriller development guide](https://github.com/werg/tendriller/blob/master/docs/DEVELOPMENT.md)
documents the maintained host, browser, native transport and first-app gates.
Run those against the same archive graph to qualify RTC, relay, actual Worker
storage, publication and live failover. This cookbook's fact transfer is direct,
so its report covers replica behavior and native disk reopen.
