# 对外契约与版本策略（试点版）

更新日期：2026-04-17

本文档定义对外试点阶段的最小稳定契约，目标是保证 SDK/CLI 在升级过程中的可预期性。

## 1. 版本策略（SemVer）

仓库对外版本遵循 `MAJOR.MINOR.PATCH`：

- `PATCH`：仅修复缺陷，不改变稳定字段语义。
- `MINOR`：向后兼容地新增能力（仅新增字段/新命令/新参数，不移除稳定字段）。
- `MAJOR`：发生破坏性变更（删除稳定字段、重命名稳定字段、改变稳定字段语义）。

破坏性变更发布规则：

1. 变更进入发布前，必须提供迁移指南（见本文第 5 节模板）。
2. 至少保留一个小版本的兼容窗口（旧字段保留但标记 `deprecated`）。
3. 在发布说明中给出“受影响字段 + 替代方案 + 迁移步骤”。

## 2. SDK 稳定字段清单（试点承诺）

以下字段纳入“稳定字段”，在 `MINOR/PATCH` 版本中不做破坏性调整。

### 2.1 错误结构（`AutomationError`）

- `name`
- `code`
- `message`
- `details`

说明：`details` 会做脱敏处理；可新增子字段，但已存在子字段语义不变。

### 2.2 Trace 基础结构（`TraceStep`）

- `traceVersion`
- `schema`
- `runId`
- `stepId`
- `name`
- `layer`
- `status`
- `startedAt`
- `endedAt`（可选）
- `durationMs`（可选）
- `sessionId`（可选）
- `pageId`（可选）
- `actionId`（可选）
- `attempt`（可选）
- `maxAttempts`（可选）

### 2.3 动作结果（`ActionResult`）

- `action`
- `target`（可选）
- `selector`（可选）
- `readiness`（可选）
- `waitFor`（可选）
- `waitResult`（可选）
- `recovery`（可选）
- `details`（可选）

### 2.4 搜索流程结果（`SearchFlowResult`）

- `submitMode`
- `inputTarget`（可选）
- `submitTarget`（可选）
- `diagnostics`（可选）
- `snapshot`（可选）

## 3. CLI 稳定字段清单（试点承诺）

CLI JSON 输出中，以下顶层字段为稳定字段：

### 3.1 成功输出

- `ok`
- `command`
- `result`
- `trace`
- `network`（启用观察器时）
- `console`（启用观察器时）

补充稳定字段：

- `command=action` 时包含 `action`
- `command=flow` 时包含 `flow`

### 3.2 失败输出

- `ok`
- `error.name`
- `error.message`

若为自动化错误（`AutomationError`），还包含稳定字段：

- `error.code`
- `error.layer`
- `error.details`

## 4. Experimental 能力标注

以下能力标注为 `experimental`（允许在 `MINOR` 中调整细节，但需在发布说明注明）：

- 复杂 DOM 深度定位链路（`shadow >>> iframe >>> element` 的组合场景）
- 组件型 `combobox/select` 回退策略
- anti-bot 降级矩阵（`strict/warn/observe`）与策略映射细节

稳定承诺边界：

- `experimental` 能力的“存在性”保持不变（能力仍可调用）。
- 其内部策略细节（阈值、回退顺序、细粒度检查键）允许迭代。

## 5. 迁移指南模板（v1 -> v2）

每个 `MAJOR` 发布必须附带如下模板：

### 5.1 变更摘要

- 版本：`v1 -> v2`
- 变更类型：`breaking`
- 影响面：`SDK/CLI/Trace/Flow`

### 5.2 受影响字段

| 旧字段 | 新字段 | 变更类型 | 说明 |
| --- | --- | --- | --- |
| `oldField` | `newField` | rename/remove/semantic-change | 具体影响 |

### 5.3 迁移步骤

1. 升级依赖到 `v2`。
2. 按“受影响字段”表完成字段替换。
3. 运行 `pnpm lint`、`pnpm test`。
4. 运行一次 smoke gate（建议 `pnpm smoke:gate:ci`）。

### 5.4 回滚方案

- 保留 `v1` 锁定版本。
- 若迁移失败，回滚到 `v1` 并附带失败样本（trace + report）再重试。

