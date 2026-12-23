# Check the packed peer application

Install the Chronolog session archive into a fresh consumer directory and run the
cookbook. Supply the SDK archive from the same Tendriller build to check the SDK
in that directory too. Add the matching kit archive and the Wasm OS image to
execute the five Contrib template domains and the Wasm OS bridge against real
installed sessions.

```sh
npm run test:packed-peer -- \
  --artifact /exact/chronolog-peer-session.tgz \
  --sdk /exact/tendriller-sdk.tgz \
  --kit /exact/tendriller-kit.tgz \
  --os-image /exact/chronolog-wasm-os-nixpkgs.tgz \
  --output /new/peer-check
```

The log-service consumer uses the native device store, private log and
settlement APIs from the supplied archive. It requires exactly one accepted
claim for two competing writers, compares the retained signed fact and its
encrypted service entry across retry, and verifies a page replay certificate
against an independently captured reader cut. It also checks rejected SQL
operations, hidden-sender signatures, wrong-recipient lockboxes, access after a
group rotation, and an offline reopen from the original SQLite file. The
template consumers inspect the schemas of the on-log bound programs and
execute the original success and rejection cases. The Wasm OS check uses the
image named by the pinned Tendriller checkout's `test/artifacts/external.json`.

For local implementation work, add `--development`. This accepts a dirty
Chronolog archive while still checking every file digest and records
`qualified: false`, the source state, archive hashes and exact fixture hashes.
Development reports never qualify a release. Development can also run from a
dirty Contrib checkout; its observed source state remains explicit. The default
gate requires a clean Contrib checkout, a clean Chronolog archive and, when Tendriller packages are supplied, a clean matching
Tendriller composition. `--composition` is optional only for development runs.

The template scenario checks reviewed inventory transfers and side-effect-free
simulation, the administrator-only `bin_grants` policies (an ordinary writer's
insert, update and delete are refused with `rls_denied`, the administrator's
accepted, and only the administrator's grant opens a bin to the writer),
decision status transitions, valid habit check-ins, fixed shared and
personal knowledge routes, and retained call transcripts. It submits malformed
commands directly to the pinned programs to confirm that host validation cannot
be bypassed. All template commands and queries use declarative fixed routes.
The OS scenario starts the kit's real Wasm shell, verifies a fact-free read and
an atomic shell/VFS write, and validates `chronolog-view/v1` output.

The report records the Node/OpenSSL versions, the platform and the observed
results. `npm run check` does not run this archive scenario.

The [Tendriller development guide](https://github.com/werg/tendriller/blob/HEAD/docs/DEVELOPMENT.md)
documents the maintained host, browser, native transport and first-app gates.
This cookbook's fact transfer is direct, so its report covers replica behavior
and native disk reopen.
