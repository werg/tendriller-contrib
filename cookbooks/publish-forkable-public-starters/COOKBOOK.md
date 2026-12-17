---
id: "publish-forkable-public-starters"
title: "Publish a public starter people can try privately"
summary: "Publish a read-only public source and offer a named, temporary or permanent copy without equating a public link with editor access."
group: "Build on the session"
choices: ["Local scratchpad or separate page", "Read-only starter or explicit guest contribution"]
evidence: "exercised"
related: ["fork-workspaces-and-processes", "govern-guests-and-derivations", "remix-and-snapshot-apps"]
sources: ["tendriller:docs/PAGE_FORKS.md", "tendriller:docs/tutorial/shared/helpers/forks-view.mjs", "tendriller:session/log-forks.mjs", "tendriller:scripts/test/desktop-domain.test.mjs", "tendriller:tools/cli/test/page-forks.test.mjs", "tendriller:session/log-public-reader.mjs"]
---

# Publish a public starter people can try privately

Publish with `--access read` and share the clean `bare_url`, not the owner's keyed page URL. Confirm live content and source have no credentials, private attachments or data you cannot disclose. Try the primary interaction while signed out before handing over the link. A public reader can verify receipted entries against the genesis notary key without joining the page; this grants no write role. Add a visible copy option instead of making the source editable by strangers.

Use the supplied starter bar (`@tendriller/kit/starter-bar`) or Named Forks panel (`@tendriller/kit/helpers/forks-view`). **Try locally** needs no access to the shared write path. **Fork to my Tendriller** uses the provider for a separate, signed-in page; a temporary tryout has `lifetime: 'ephemeral'` (24 h). A permanent named fork has independent ownership. A public-readable announced fork can be opened in the Gallery by signed-out visitors, but announcing and granting public read are separate settings. Keep the two-tab handoff open until it reports the copied log ready.

Try both a populated public workspace and an unused signed inbox; bindings should survive in both. Verify the source is unchanged, and attempt a copy with a private reference or an oversized public closure: it must fail rather than return a partially restored workspace. If you also let visitors write on the source, make that a separate, visible guest policy.

## Run the checks

For a starter with a running editor, try a save from a fresh visitor session. Verify the file and process exit on a second device before publishing the starter.

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- publish-forkable-public-starters`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
