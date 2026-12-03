# Check the installed private-proof package

This separate qualification runner requires a clean peer-session archive that
ships the enabled fixed device-registry proof profile and both pinned verifier
assets, plus the genuine final projection and admission receipts from the same
Chronolog proof implementation.

```sh
npm run test:packed-proof -- \
  --artifact /exact/chronolog-peer-session.tgz \
  --fixtures /exact/chronolog/proofs/device-registry/fixtures \
  --output /new/proof-check
```

The runner installs only the supplied public archive with lifecycle scripts
disabled. It checks clean provenance and every recorded package file hash,
then resolves both WASM assets through their public package exports. Each
fixture must contain `receipt.bin`, `journal.json`, `unresolved-receipt.bin` and
`expected.json`; the admission fixture lives in the `admission` subdirectory.

The consumer requires both fixtures to prove an actual `valid: true` predicate.
It checks the final receipts through the public dynamic and static verifier APIs, publishes proof certificates into public CAS, and verifies
them again from a fresh store containing only their public closure. The static
path forbids runtime compilation. Unresolved assumptions, altered receipts,
the wrong target and a changed public predicate must fail. Verification retains
the fixed default fuel budget and 16 MiB memory limit.

`report.json` records the source commit/tree, archive and dependency-lock hashes,
the copied consumer and fixture hashes, both verifier hashes, and the observed
results. The fixture directory supplies data only; the consumer imports no
Chronolog source files. This native check does not qualify browser or Worker
execution, proof generation, general private programs, or deployment.

The pinned-siblings CI job selects the archive named in Tendriller's exact
dependency manifest and both fixtures from the pinned Chronolog checkout. It
requires the report's source commit and tree to match that checkout and uploads
the successful report. It does not rebuild or regenerate proofs.

## Qualification status

The committed [report](report.json) records a successful run on Node 24.22.3
against clean Chronolog commit `e769211f009279f0e16befac5eaab51c998d574e`
(tree `35b365611a25ea1c09677142519fd145c2193fbb`). The archive SHA-256 is
`7b082e63127d08bef959981371994c16d805089b0e4c938e95316cbdef826ce9`.
Both genuine 236,537-byte receipts passed public observation verification,
static/dynamic verifier agreement, and cold public-CAS replay. Unresolved
assumptions, receipt tampering, the wrong target, and a changed predicate were
rejected; the static path attempted no dynamic compilation.

Missing assets, unsupported profiles, invalid receipts or failed assertions are
failures. The ordinary cookbook checks validate the runner's source and guidance;
the pinned-siblings CI job runs this package integration scenario independently.
The report qualifies this exact archive and fixture pair, not every possible
registry workload or proof generation time.
