# Smoke 回归基线说明

本文件定义真实站点 smoke 回归的标准运行入口、产物路径与基线更新口径。

## 标准运行入口

- 默认运行：`pnpm smoke:real-sites-cn`
- 更新基线：`pnpm smoke:real-sites-cn:update-baseline`
- 扩展站点：`pnpm smoke:real-sites-cn:extra`
- 门禁判定：`pnpm smoke:gate`
- 校验阈值配置：`pnpm smoke:gate:validate-config`
- CI 门禁：`pnpm smoke:gate:ci`

扩展站点默认读取 `smoke-sites-cn.extra.json`，也可用 `--sites-file <path>` 指定自定义配置。
如需临时禁用某条站点配置，可设置 `enabled: false`。

更新基线会覆盖 `smoke-baseline.json`，其余产物不受影响。

## 门禁判定（smoke gate）

`smoke:gate` 会读取 `smoke-latest.json`（必需）以及 `smoke-compare.json` / `smoke-trend.json`（可选），输出 PASS/FAIL 并在失败时返回非 0 退出码，方便直接接入 CI。

默认阈值：

- `minTotalPaths = 6`
- `minAdjustedSuccessRate = 0.6`
- `maxUnblockedFailureRate = 0.2`
- `maxBlockedRate = 0.5`
- `maxAverageSiteDurationMs = 30000`
- `allowBuckets = BOT_CHALLENGE`

常用参数：

- `--latest <path>`
- `--compare <path>`
- `--trend <path>`
- `--threshold-config <path>`
- `--threshold-profile <name>`（需配合 `--threshold-config`）
- `--min-adjusted-success-rate <number>`
- `--max-unblocked-failure-rate <number>`
- `--max-blocked-rate <number>`
- `--max-average-site-duration-ms <number>`
- `--max-adjusted-regression <number>`
- `--max-hot-bucket-count <number>`
- `--max-failure-layer-rate <layer=rate,...>`（示例：`wait=0.2,locator=0.1`）
- `--max-recovery-strategy-hits <strategy=count,...>`（示例：`wait-layer-strategy=3`）
- `--allow-buckets <bucket1,bucket2>`
- `--json`

阈值优先级（从低到高）：

1. 默认阈值（内置）
2. `--threshold-config` 中 `base`
3. `--threshold-config` 中 `profiles.<name>`
4. 命令行阈值参数（如 `--max-blocked-rate`）

阈值配置文件示例（JSON）：

```json
{
  "base": {
    "minTotalPaths": 8,
    "maxBlockedRate": 0.4,
    "maxFailureLayerRate": {
      "wait": 0.2,
      "locator": 0.1
    }
  },
  "profiles": {
    "ci": {
      "minAdjustedSuccessRate": 0.7,
      "maxFailureLayerRate": {
        "wait": 0.15
      },
      "maxRecoveryStrategyHits": {
        "wait-layer-strategy": 3
      }
    }
  }
}
```

项目内置阈值文件：`smoke-gate.thresholds.json`，其中 `ci` profile 供 CI 默认使用。
项目内置 schema 文件：`smoke-gate.thresholds.schema.json`，用于阈值配置格式约束。

## CI 接入（GitHub Actions 示例）

仓库已提供示例工作流：`.github/workflows/smoke-gate-ci.yml`。

核心步骤：

1. 安装依赖（Node 22 + pnpm）
2. 运行 `pnpm smoke:gate:validate-config` 校验阈值配置与 schema 基础结构
3. 运行 `pnpm smoke:real-sites-cn` 生成 latest/compare/trend 产物
4. 运行 `pnpm smoke:gate:ci` 使用 `smoke-gate.thresholds.json` 的 `ci` profile 判定 PASS/FAIL
5. 上传 `output/real-sites-cn/*.json` 作为诊断产物

## 分批与定点运行

- `--limit <n>`：限制本次最多跑 n 个站点
- `--site-ids <id1,id2>`：只跑指定站点 id
- `--batch <name>`：只跑指定批次（extra 配置中可设置 `batch`）
- `--only-extra`：仅跑 extra 站点（不包含 base）
- `--include-disabled`：包含 `enabled: false` 的站点

## 产物与含义

- `output/real-sites-cn/smoke-baseline.json`
  - 固定基线（默认只在首次生成，或显式更新时覆盖）
- `output/real-sites-cn/smoke-history.json`
  - 历史记录（每次追加）
- `output/real-sites-cn/smoke-latest.json`
  - 最新完整报告（每次覆盖）
- `output/real-sites-cn/smoke-compare.json`
  - 基线 vs 最新的对比摘要
- `output/real-sites-cn/smoke-trend.json`
  - 历史趋势汇总（成功率、耗时、失败桶序列）
  - 包含热桶/上升桶洞察与阈值

## smoke-latest.json 结构摘要

```json
{
  "runId": "real-sites-cn-...",
  "generatedAt": "2026-04-13T00:00:00.000Z",
  "totalSites": 0,
  "totalPaths": 0,
  "successPaths": 0,
  "successRate": 0,
  "adjustedTotalPaths": 0,
  "adjustedSuccessPaths": 0,
  "adjustedSuccessRate": 0,
  "blockedTotalPaths": 0,
  "blockedSuccessPaths": 0,
  "blockedSuccessRate": 0,
  "averageSiteDurationMs": 0,
  "failedPaths": [
    {
      "siteId": "site-id",
      "siteName": "Site Name",
      "path": "click",
      "errorName": "AutomationError",
      "errorCode": "TIMEOUT",
      "errorLayer": "wait",
      "errorBucket": "BOT_CHALLENGE",
      "botSignalCount": 2,
      "botSignalKeywords": ["captcha", "challenge"],
      "message": "...",
      "flaky": false
    }
  ],
  "failureBuckets": {
    "BOT_CHALLENGE": 0
  },
  "failureLayers": {
    "wait": 0
  },
  "recoveryStats": {
    "pathsWithRecovery": 0,
    "recoveredPaths": 0,
    "totalAttempts": 0,
    "totalWaitMs": 0,
    "strategyBuckets": {}
  },
  "recoveryStrategyBuckets": {},
  "botSignalStats": {
    "suspectedPaths": 0,
    "totalSignals": 0,
    "siteCount": 0,
    "sites": [],
    "keywordBuckets": {},
    "sourceBuckets": {}
  },
  "failureClusters": [
    {
      "bucket": "BOT_CHALLENGE",
      "count": 0,
      "rate": 0,
      "sites": ["site-id"],
      "flakyCount": 0,
      "layerBuckets": { "wait": 0 },
      "strategyBuckets": {},
      "samples": [
        { "siteId": "site-id", "path": "click", "message": "..." }
      ]
    }
  ],
  "blockedSites": ["site-id"],
  "flakyPaths": [
    { "siteId": "site-id", "siteName": "Site Name", "path": "click" }
  ],
  "results": [
    {
      "id": "site-id",
      "name": "Site Name",
      "url": "https://example.com",
      "keyword": "TypeScript",
      "difficulty": "easy",
      "startedAt": "2026-04-13T00:00:00.000Z",
      "endedAt": "2026-04-13T00:00:01.000Z",
      "durationMs": 1000,
      "paths": [
        {
          "path": "click",
          "success": true,
          "durationMs": 1000,
          "snapshot": {
            "url": "https://example.com",
            "title": "Example",
            "inputCandidateCount": 0,
            "submitCandidateCount": 0
          },
          "usedInputTarget": { "selector": "#search" },
          "usedSubmitTarget": { "text": "Search", "role": "button" },
          "error": {
            "name": "AutomationError",
            "message": "...",
            "code": "TIMEOUT",
            "details": {}
          },
          "trace": {
            "runId": "real-sites-cn-...",
            "outputDir": "output/real-sites-cn",
            "tracePath": "output/real-sites-cn/...trace.jsonl",
            "reportPath": "output/real-sites-cn/...report.json"
          },
          "network": { "total": 0, "failed": 0 },
          "flaky": false
        }
      ]
    }
  ]
}
```

## 对比口径

- `successRate`：成功路径 / 总路径
- `adjustedSuccessRate`：剔除已标记为不稳定路径后的成功率
- `failureBuckets`：按错误码/错误名聚合的失败计数
- `failureLayers`：按失败层级（`locator/readiness/action/wait/recovery/unknown`）聚合
- `failureBuckets` 支持 `BOT_CHALLENGE`（反爬/安全验证命中）
- `failedPaths`：失败路径列表（包含站点、路径、错误与不稳定标记）
- `failedPaths.errorLayer`：单条失败样本对应失败层级
- `failedPaths.recovery*`：单条失败样本恢复尝试摘要（次数、策略、等待耗时）
- `flakyPaths`：已标记为不稳定的路径清单（来自站点配置）
- `blockedSites`：被 `BOT_CHALLENGE` 命中的站点列表
- `blockedSuccessRate`：仅统计 `BOT_CHALLENGE` 样本的成功率（默认 0）
- `recoveryStats`：恢复链路总体统计（路径数、尝试次数、总等待耗时）
- `recoveryStrategyBuckets`：恢复策略命中次数聚合
- `botSignalStats`：反爬信号统计（命中路径数、信号总数、关键词/来源聚合）
- `failedPaths.botSignal*`：失败路径上的反爬信号数量与关键词摘要

## 失败聚类与趋势阈值

- `failureClusters`：按错误桶聚合的失败详情（站点、样例、占比）
- `smoke-trend.json` 的 `insights`：热桶/上升桶与阈值
  - `hotBucketMinCount`：默认 2
  - `hotBucketMinRate`：默认 0.2

## 趋势解读规则

- 样本窗口：默认取最近 5 次运行
- 热桶：单次运行满足 `hotBucketMinCount` 或 `hotBucketMinRate`
- 上升桶：相邻两次运行 `count` 增长且 `delta >= 2`
- 稳定问题：桶在最近 5 次中出现 >= 3 次
- 偶发问题：桶仅出现 1 次或连续两次不再出现
- `BOT_CHALLENGE` 只记入阻断统计，不进入稳定性判读

## 备注

- 不稳定路径在站点配置中显式标记，用于回归统计口径一致化。
- 如需调整口径，请同步更新 `docs/TEST_MATRIX.md` 与 `docs/ACCEPTANCE_REPORT.md`。
- smoke 运行结束会主动关闭页面与浏览器会话，避免遗留进程。

## 稳定性判读

- 稳定性判读默认基于 `adjustedSuccessRate`（剔除 `flakyPaths`）。
- `BOT_CHALLENGE` 不计入稳定性判读，用 `blockedSuccessRate` 单独跟踪挑战是否解除。


## 2026-04 Incremental Updates

- smoke-latest.json adds `complexDomStats`: per-path stratification by diagnostics buckets (`complex / normal / unknown`) with `totalPaths / successPaths / successRate`.
- smoke-history.json now persists `complexDomStats` for each run entry to support baseline comparison across runs.
- smoke-trend.json `runs` adds DOM stratification metrics: `complexDomPathCount`, `complexDomSuccessRate`, `normalDomPathCount`, `normalDomSuccessRate`, `unknownDomPathCount`, `domDetectionCoverage`.
- smoke-trend.json `insights.latest` includes the same DOM stratification metrics for quick triage.
- smoke-gate CLI adds anti-bot thresholds: `--max-bot-suspected-rate` and `--max-bot-signal-count`.

- smoke-gate adds complex DOM thresholds: `--min-dom-detection-coverage` and `--min-complex-dom-success-rate`.
- threshold config supports `minDomDetectionCoverage` and `minComplexDomSuccessRate` in both `base` and `profiles.*`.
- smoke-trend.json `insights.complexDom` adds regression signals for complex DOM paths (drop from previous run, drop from window average, coverage drop, down streak).
- `insights.complexDom.regression.reasons` uses codes: `DROP_FROM_PREV`, `DROP_FROM_WINDOW_AVG`, `COVERAGE_DROP`, `DOWN_STREAK`.
- smoke-gate supports `--max-complex-dom-regression-flags` to hard-fail CI when `insights.complexDom.regression.flagged` is raised.
- smoke-gate supports reason-level gating via `--max-complex-dom-regression-reason-hits` and config key `maxComplexDomRegressionReasonHits` (example: `COVERAGE_DROP=0`, `DOWN_STREAK=1`).
- built-in profiles now include `ci`, `ci-strict`, and `ci-warn`; quick commands: `pnpm smoke:gate:ci`, `pnpm smoke:gate:ci:strict`, `pnpm smoke:gate:ci:warn`.
- profile selection guidance is documented in `docs/SMOKE_GATE_PROFILE_MATRIX.md`.
- template crystallization command: `pnpm smoke:template:suggest` to generate `output/real-sites-cn/smoke-template-suggestions.json`.
- regression report command: `pnpm smoke:report` to generate `output/real-sites-cn/smoke-report.json` and `output/real-sites-cn/smoke-report.md`.
- task board for unfinished work: `docs/TASK_BOARD.md`.
- CI workflow now runs `smoke:template:suggest` and `smoke:report`, publishes `smoke-report.md` to step summary, and uploads report artifacts.
- smoke-gate now outputs explicit severity (`PASS / WARN / FAIL`); WARN keeps exit code 0, FAIL returns non-zero.
- smoke-gate thresholds now support `warnOnlyChecks` (also available via CLI flag `--warn-only-checks <key1,key2>`).
- smoke history retention policy is available via `--history-keep-days` and `--history-keep-count` (or env `SMOKE_HISTORY_KEEP_DAYS` / `SMOKE_HISTORY_KEEP_COUNT`) in `smoke:real-sites-cn`.
- manual cleanup command: `pnpm smoke:history:prune` (supports `--dry-run`).
- retention summary artifact: `output/real-sites-cn/smoke-history-retention.json`.
- optional stale report cleanup is explicit opt-in:
  - `smoke:history:prune -- --delete-stale-reports --delete-stale-reports-confirm YES`
  - `smoke:real-sites-cn -- --history-delete-stale-reports --history-delete-stale-reports-confirm YES`
- baseline updates now emit audit records (`who/when/why/from/to`) to `output/real-sites-cn/smoke-baseline-audit.json`.
- baseline audit metadata can be passed via `--baseline-audit-by`, `--baseline-audit-reason` (or env `SMOKE_BASELINE_AUDIT_BY`, `SMOKE_BASELINE_AUDIT_REASON`).
- audit viewer command: `pnpm smoke:baseline:audit` (supports `--json` and `--limit`).
