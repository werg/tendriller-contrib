# Check the public collaboration composition

Run the [packed peer check](../../run-a-peer-application/checks/README.md)
with both the public Chronolog session and Tendriller SDK archives. The
collaboration scenario installs the collaboration reducer as a hash-pinned
package with SQLite capability, authors a thread message through the public
client, transfers the facts between independent signers, and checks the receiving
view's exact operation provenance and converged state root.

For physical attachments and browser owner behavior, use the maintained
collaboration and first-app suites in the selected Tendriller checkout.

```sh
npm run build:artifacts
npm run test:collaboration
npm run test:collaboration:browser
npm run check:release
```

For the board and discussion layouts, start from the verified first-app kit.
Copy the two HTML layouts, style and page module, and wire the
[bootstrap](../snippets/bootstrap.mjs) and [Worker](../snippets/worker.mjs)
through the starter build. Keep the kit's shared browser-profile, page Worker
and enrollment helpers. Update the starter’s asset entries and publish the
complete graph together. Supply the page's own `configuration.json` alongside
the deployment bootstrap. Authorize the viewer and each independent reviewer
through the page's device-admission flow.

Verify an actual request, claim, contribution, and accepted result at both
desktop and phone widths. Also exercise two local drafts, exact retry after an
uncertain reply, independent reviewer enrollment, and both panels after reload.
