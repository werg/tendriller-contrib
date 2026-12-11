# Sources and terms

This collection holds adaptable design guides for Tendriller and Chronolog
pages, with small snippets and runnable checks. Copied snippets become
application-owned source; they are not a component library or dependency graph.

## Cookbook sources

A cookbook's `sources:` frontmatter names the files it was written from, as
`<repo>:<path>`, for example `tendriller:docs/STATE_MODELS.md` or
`chronolog:docs/PACKAGES_AND_DERIVATIONS.md`.
`npm run check:content` verifies that each path exists: always for this
repository, and for `tendriller` or `chronolog` when that repository is checked
out next to this one. A source is a reading pointer, not an installed
dependency.

The source-reference job in `.github/workflows/ci.yml` checks the immutable
`TENDRILLER_SOURCE` and `CHRONOLOG_SOURCE` checkpoints. Keep the two source files
in sync with CI and advance them together with the documented contracts.
`check-checkpoints.mjs` compares them to CI and checks the peer-session archive
recorded in Tendriller's exact tree: there is one Chronolog checkpoint for the
composition. `npm run test:recipes` then exercises the [checkpoint-backed
recipes](guides/validation.md#run-the-checkpoint-backed-recipes) against those trees.

The packed-consumer job builds the pinned Tendriller checkpoint, checks its clean
artifact identity, and exercises native peers and all five Contrib template
domains against that same Chronolog archive on Node 22 and 24. It checks pinned
command and query descriptions without a client-supplied definition, named
execution and malformed-input rejection, and the exported OS bridge with the
kit's real Wasm shell. A source pointer alone
does not qualify an executable artifact. Development runs may use dirty archives
only with `--development`; their reports explicitly record `qualified: false`.
Fresh clean-artifact reports are required when the composition changes. Browser,
transport and deployed-service qualification remain separate gates.

## Terms

Existing attribution and third-party notices apply; this repository grants no
additional license. Evidence labels describe reviewed prose or exercised checks,
not universal guarantees.

Maintainer: [werg](https://github.com/werg).
