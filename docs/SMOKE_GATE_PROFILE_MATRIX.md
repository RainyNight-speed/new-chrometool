# Smoke Gate Profile Matrix

Date: 2026-04-17

This page defines the anti-bot degrade contract `strict / warn / observe` and how it maps to smoke gate checks.

## Degrade Contract

- `strict`: keep original gate behavior; failing checks stay hard-fail.
- `warn`: degrade anti-bot related checks to warn-only while keeping other checks hard-fail.
- `observe`: degrade all enabled checks to warn-only; used for signal collection windows.

## Check Mapping

`warn` mode marks the following keys as warn-only (union with existing `warnOnlyChecks`):

- `maxBlockedRate`
- `maxBotSuspectedRate`
- `maxBotSignalCount`
- `maxFailureLayerRate:wait`

`observe` mode maps all enabled checks into `warnOnlyChecks`, including dynamic keys such as:

- `maxFailureLayerRate:<layer>`
- `maxRecoveryStrategyHits:<strategyId>`
- `maxComplexDomRegressionReasonHits:<reason>`

## Decision Matrix

| Scenario | Target | Recommended Mode | Why |
| --- | --- | --- | --- |
| Daily PR gate | Keep signal/noise balanced | `strict` | Default blocking behavior for actionable regressions. |
| Anti-bot volatility window | Avoid noisy blocking while still tracking risk | `warn` | Bot pressure is visible as WARN without blocking merge. |
| New site onboarding / large migration | Keep telemetry flowing first | `observe` | No hard-fail, fast iteration with full warning visibility. |
| Release cut / freeze | Minimize latent risk | `strict` | Ensure all checks are blocking before release. |

## Commands

Use the same threshold profile (`ci`) and switch only degrade mode:

- `pnpm smoke:gate:ci:degrade:strict`
- `pnpm smoke:gate:ci:degrade:warn`
- `pnpm smoke:gate:ci:degrade:observe`

Legacy profile commands are still available:

- `pnpm smoke:gate:ci`
- `pnpm smoke:gate:ci:strict`
- `pnpm smoke:gate:ci:warn`

## CI Example

Use a matrix to run all degrade modes in one workflow:

```yaml
strategy:
  matrix:
    degrade_mode: [strict, warn, observe]

steps:
  - name: Run smoke gate by degrade mode
    run: pnpm smoke:gate:ci:degrade:${{ matrix.degrade_mode }}
```
