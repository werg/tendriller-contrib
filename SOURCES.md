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

`TENDRILLER_SOURCE` and `CHRONOLOG_SOURCE` each name one upstream commit, and CI
checks out those two. Advance them together: the Chronolog commit is the one
Tendriller's installed `@chronolog/peer-session` was built from, which the packed
peer job verifies. `check-checkpoints.mjs` checks that every source path and link
exists at those commits. `npm run test:recipes` then exercises the [checkpoint-backed
recipes](guides/validation.md#run-the-checkpoint-backed-recipes) against those trees.

The packed-consumer job builds the pinned Tendriller checkpoint, checks its clean
artifact identity, and exercises native peers and all five Contrib template
domains against that same Chronolog archive on Node 24. It checks pinned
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
