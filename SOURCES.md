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
Tendriller and Chronolog checkpoints recorded there. The root `TENDRILLER_SOURCE`
must match the workflow's Tendriller pin; `npm run check` rejects a mismatch,
duplicate workflow pins or a root value that is not a full commit SHA. Advance
both Tendriller references together with changes to the documented source
contracts, and select the matching Chronolog composition. Its separate packed
peer job builds that Tendriller checkpoint, checks its clean artifact identity,
and exercises the existing native peer and collaboration consumers with the
same pinned Chronolog archive on Node 22 and 24. This qualifies those public
package paths; browser, transport and deployed-service qualification remain
separate gates.

## Terms

Existing attribution and third-party notices apply; this repository grants no
additional license. Evidence labels describe reviewed prose or exercised checks,
not universal guarantees.

Maintainer: [werg](https://github.com/werg).
