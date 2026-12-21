# Core release fixture

`dist/` is a release directory exactly as core's release script writes it: `manifest.json`,
`composition.json` and the seven archives the composition binds (`sdk`, `runtime`, `engine`,
`tools`, `kit`, `session`, `starter`). `test/release-selection.test.mjs` feeds it to
`distribution/release-selection.mjs`, so the consumer is tested against core's real layout and
not against a layout this repository wrote for itself.

Nothing in `dist/` is hand-written. `regenerate.mjs` runs core's `prepareRelease()`
(`scripts/release-composition.mjs`) over the tiny synthetic checkout that core's own composition
test builds, then copies the manifest, the composition and the archives it binds.

Generated from Tendriller `d82826225ad7c20c31df2ed4d65b3dae2f538dae` (`scripts/release-composition.mjs`
as of `9f30559a`, which no longer ships `@chronolog/authority`). The commit ids inside the
documents belong to the synthetic checkout, not to a real release.

## Regenerate

Regenerate when core changes its composition (roles, profiles, Chronolog sources):

```sh
node test/fixtures/core-release/regenerate.mjs                 # sibling checkout at ../tendriller
node test/fixtures/core-release/regenerate.mjs /path/to/tendriller
node --test test/release-selection.test.mjs
```

The output is not reproducible byte for byte, so regenerate only for a real change and name the core
commit above. `regenerate.mjs` reads the `fixture()` builder out of core's composition test, so it
follows that test's layout; if core moves the builder, update the script, not the fixture.

When a sibling Tendriller checkout is present, the test also compares `CURRENT_PROFILES` with
core's exported `FIRST_APP_PROFILES`, so a profile change in core fails there before the fixture
is regenerated.
