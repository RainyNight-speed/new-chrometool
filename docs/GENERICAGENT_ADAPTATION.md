# GenericAgent Adaptation Notes

Date: 2026-04-16

## Goal

Capture concrete, low-risk ideas from `lsdefine/GenericAgent` and map them to this project roadmap.

## Observations

1. GenericAgent emphasizes a minimal core loop and a small atomic toolset.
2. GenericAgent uses layered memory (L0-L4) and writes back execution experience.
3. GenericAgent turns successful execution paths into reusable skills.
4. GenericAgent includes scheduler integration for recurring jobs.

## Mapping to new-chrometool

### A. "Skill crystallization" for flows (high value)

- Current status:
  - We already output structured diagnostics and trend signals.
  - We already have `SearchTemplate` and profile validation.
  - We now generate `smoke-template-suggestions.json` from `smoke-latest.json`.
- Delivered implementation:
  - command: `pnpm smoke:template:suggest`
  - output: `output/real-sites-cn/smoke-template-suggestions.json`
  - selection policy:
    - pick top successful path per site,
    - keep only stable selector fields (`selector`) and submit mode,
    - emit a candidate `SearchProfile` patch with template hint.

### B. Memory layering for regression knowledge (medium value)

- Current status:
  - We have latest/history/compare/trend artifacts.
- Gap:
  - There is no explicit "memory tier" contract for what should be retained short-term vs long-term.
- Minimal next step:
  - Define 3-tier retention policy in docs:
    - Tier-1 (session): current run report and traces,
    - Tier-2 (working): latest/history/trend for active tuning,
    - Tier-3 (archive): sampled historical runs for monthly baselines.

### C. Reason-level gate strategy profiles (already started)

- Current status:
  - `ci`, `ci-strict`, `ci-warn` profiles exist.
  - reason-level complex-DOM gate keys are available.
- Delivered implementation:
  - Added one-page profile matrix: `docs/SMOKE_GATE_PROFILE_MATRIX.md`
  - Includes:
    - when to run `ci-strict`,
    - when to fallback to `ci`,
    - when to only alert via `ci-warn`.
  - Added regression report generator:
    - command: `pnpm smoke:report`
    - outputs: `output/real-sites-cn/smoke-report.json` and `output/real-sites-cn/smoke-report.md`

### D. Scheduler integration for unattended smoke runs (future)

- Current status:
  - Commands are scriptable but not scheduled by default.
- Minimal next step:
  - Add an optional scheduled runner document and example job config.
  - Keep scheduler out of core SDK; treat it as integration layer.

## Out of Scope (for now)

- Dynamic code-generation tools.
- Full autonomous self-modifying loop.
- Large memory subsystem refactor.

## Decision

Prioritize A and C first (fast feedback, low risk), then B, and keep D as optional integration.
