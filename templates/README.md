# Downloadable page templates

These five templates are maintained in Contrib: Call, Decision Log, Habit
Tracker, Inventory and Knowledge. Desktop, Commons, Home and other built-in
starters are shipped by the selected Tendriller kit; use `tendril template list`
to discover those instead of copying them into this catalog.

Each manifest uses `tendriller-template/v1`: the name matches its folder, the
version is semantic, and `choose` gives short use cases. Keep metadata in
`template.json`; `page.name` can substitute `{{title}}` and the title parameter
is bounded to 200 characters. Keep named data routes in `domain.mjs` and
runtime settings in `tendril.json` (declarative) or `setup.mjs` (scripted).
For instance behavior and update choices see [the template cookbook](../cookbooks/produce-pages-from-templates/COOKBOOK.md).

Run `npm run build` at the collection root to generate the catalog and
reproducible template archives. The tracked `index.json` shows file digests;
the deployed `dist/static/templates/index.json` also pins each archive's SHA-256
and byte length. The checkpoint-backed check loads all five with the pinned
CLI template loader. The packed consumer then executes their declared domains
using the installed kit and peer-session archives; it does not certify every UI
flow or a production host.
