---
id: "monitor-a-run-from-the-session-page"
title: "Monitor a long run from the session page"
summary: "Push machine metrics and result series from an agent to its session page with bounded storage, one unit per chart, and batched writes."
group: "Make sense of information"
tags: ["metrics", "charts", "monitoring", "agents"]
choices: ["Metric tile or chart", "Batch interval", "Which series to keep"]
capabilities: ["session-pages", "streams"]
evidence: "exercised"
related: ["present-live-measurements", "ingest-bounded-telemetry", "show-agent-progress"]
sources: ["tendriller:docs/tutorial/shared/helpers/session-companion.mjs", "tendriller:docs/tutorial/shared/ui/charts.mjs", "tendriller:docs/tutorial/templates/session/template.json"]
---

# Monitor a long run from the session page

Training runs, benchmarks, migrations and test suites take long enough that a person
wants a glance at the machine and the results without a terminal.

## Metrics: one unit per chart

`tendril session metric cpu 63 --unit %` (or `companion.metrics.push('cpu', 63, { unit: '%' })`)
appends a point to the chart `machine.cpu`. Each metric gets its own chart because a chart
has one y-axis and one unit; mixing CPU percent and memory megabytes on one axis makes both
unreadable. The `session` template with `--preset monitor` shows the latest value of each `machine.*`
chart as a tile with a sparkline and the full chart under Activity.

Result series that belong together (passed and failed tests, loss and validation loss)
go on one chart with `companion.chart.series('tests', [{ name: 'passed', points }, …])`.

## Bounded and batched

Every point is a signed operation shared by all devices, so sample at the rate a person
reads, not the rate a machine produces: every 10 to 60 seconds is plenty. The helper
batches pushes (default 5 s) into one operation per flush, and the reducer keeps at most
1000 points per series and 8 series per chart, dropping the oldest. For high-rate
telemetry use [bounded telemetry](../ingest-bounded-telemetry/COOKBOOK.md) or ephemeral
signals and push a summary here.

## Evidence

Exercised on the local release host with `tendril session metric` and the monitor
layout at desktop and 390 px. Limits are enforced by the session reducer
(`scripts/test/session-companion.test.mjs`).
