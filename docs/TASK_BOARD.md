# Project Task Board (A/B/C)

Updated: 2026-04-17

Status legend: `TODO / DOING / DONE`

## A. Agent Observability SDK (strong trace + recoverable)

- DONE: Search diagnostics contract (environment + bot + recovery) is wired end-to-end.
- DONE: Complex-DOM trend regression reasons are enforced by smoke gate.
- DONE: Trace Schema v1 (`traceVersion` + `session/page/action` identity fields).
- DONE: CLI trace levels (`minimal/debug`) and `fail-on-unknown-error`.
- DONE: Recovery allow/deny list policies (non-recoverable should fail fast).
- DONE: Error redaction policy (URL query and credential-like data).

## B. High-success templates for CN sites / complex DOM

- DONE: Built-in templates `cn-complex-dom` and `cn-antibot-safe`.
- DONE: SearchProfile schema + runtime validation.
- DONE: Template crystallization artifact `smoke-template-suggestions.json`.
- DONE: Generic template for component-style select/combobox.
- DONE: Regression suite for mixed complex-DOM paths (Shadow DOM + iframe).
- DONE: Anti-bot degrade matrix (`strict / warn / observe`).

## C. Team regression + baseline service (clustering + trend report)

- DONE: latest/history/compare/trend artifact pipeline.
- DONE: smoke gate profiles (`ci / ci-strict / ci-warn`).
- DONE: Regression report generator (JSON + Markdown).
- DONE: Gate severity levels (`PASS / WARN / FAIL`).
- DONE: History retention and cleanup policy (days/count based).
- DONE: Baseline update audit (who/when/why).

## D. Productization closure (pilot-ready docs + gates)

- DONE: External contract and versioning policy (`EXTERNAL_CONTRACT.md`).
- DONE: 5-minute quickstart (`QUICKSTART_5MIN.md`).
- DONE: Troubleshooting handbook with 10 common issues (`TROUBLESHOOTING.md`).
- DONE: Site profile authoring guide (`SITE_PROFILE_GUIDE.md`).
- DONE: Pilot quality gate standard and rollback playbook (`PILOT_QUALITY_GATE.md`).
- DONE: Critical capability fixed regression suite (`pnpm test:critical`).

## Current DOING

- DONE: Integrate `smoke-report` into CI and publish PR-readable summary.
- DONE: Complete A/B/C unfinished engineering tasks in `TASK_BREAKDOWN.md`.
- DONE: Complete phase-4 pilot documentation and quality gate definitions in `STAGE_TASKS.md`.
- DONE: Enable pilot fast-track gate in CI (`smoke:gate:ci:degrade:observe`) for emergency release.
- DONE: Complete performance tuning for `maxAverageSiteDurationMs` and rollback to strict gate (`smoke:gate:ci`).
- DOING: Observe strict gate stability in follow-up pilot runs.

See task breakdown: `docs/TASK_BREAKDOWN.md`.
