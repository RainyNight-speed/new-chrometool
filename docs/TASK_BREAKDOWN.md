# Task Breakdown (Unfinished Work)

Updated: 2026-04-17

Status legend: `TODO / DOING / DONE / BLOCKED`

## A. Agent Observability SDK

### A-1 Trace Schema v1
- DONE A-1.1: Define `traceVersion` and schema envelope fields.
- DONE A-1.2: Add `sessionId/pageId/actionId` to trace events.
- DONE A-1.3: Add backward-compatible parser for older traces.
- DONE A-1.4: Add schema snapshot tests and version migration tests.

### A-2 CLI trace controls
- DONE A-2.1: Add `--trace-level minimal|debug` to CLI.
- DONE A-2.2: Wire trace-level into recorder output filtering.
- DONE A-2.3: Add `--fail-on-unknown-error` gate in CLI path.
- DONE A-2.4: Add CLI integration tests for flags.

### A-3 Recovery/error governance
- DONE A-3.1: Add recovery deny-list (fail-fast) by error code/layer.
- DONE A-3.2: Add recovery allow-list (retry-required) by error code/layer.
- DONE A-3.3: Add URL/query and credential-like redaction in error details.
- DONE A-3.4: Add test cases for redaction and recovery policy routing.

## B. CN Complex-DOM Templates

### B-1 Component form controls
- DONE B-1.1: Add component-style select/combobox template profile keys.
- DONE B-1.2: Add fallback selector strategy for non-native option panels.
- DONE B-1.3: Add fixture tests for select/combobox behaviors.

### B-2 Mixed DOM regression
- DONE B-2.1: Build mixed Shadow DOM + iframe fixture page.
- DONE B-2.2: Add smoke regression case using mixed DOM fixture.
- DONE B-2.3: Add trend metric check for mixed-DOM pass rate.

### B-3 Anti-bot degrade matrix
- DONE B-3.1: Define `strict/warn/observe` degrade policy contract.
- DONE B-3.2: Map policy modes to smoke gate checks and warn-only keys.
- DONE B-3.3: Add mode-specific docs and CI examples.

## C. Team Baseline Service

### C-1 Baseline audit trail
- DONE C-1.1: Define baseline audit record schema (`who/when/why/from/to`).
- DONE C-1.2: Persist audit records on baseline update operations.
- DONE C-1.3: Add CLI command to view recent audit records.
- DONE C-1.4: Add tests for audit persistence and readback.

### C-2 Historical data lifecycle
- DONE C-2.1: Add history retention policy (`keepDays` + `keepCount` union).
- DONE C-2.2: Add manual prune command (`smoke:history:prune`).
- DONE C-2.3: Emit retention summary artifact (`smoke-history-retention.json`).
- DONE C-2.4: Add optional stale report file cleanup (explicit opt-in).
