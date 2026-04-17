# 对外试点准入与发布门槛

更新时间：2026-04-17

本文档用于阶段 4.3：给出可执行的试点准入标准、发布前检查清单、固定回归套件与发布后回滚策略。

## 1. 试点准入标准

对外试点必须同时满足三类标准。

### 1.1 稳定性

- 最近一次全量校验通过：`pnpm lint` + `pnpm test`
- 最近一次 smoke 门禁达到可接受结论：`pnpm smoke:gate:ci` 输出 `PASS`
- 若使用降级模式（`warn/observe`）仅允许用于短期观察窗口，不可替代正式准入

试点快速上线临时策略（已撤销）：

- 2026-04-17 曾短时启用 `pnpm smoke:gate:ci:degrade:observe` 作为阻断门禁
- 同日完成性能优化后，`maxAverageSiteDurationMs` 已回到阈值内（6090 <= 30000）
- 已按回切规则恢复 PR 阻断门禁为 `pnpm smoke:gate:ci`

### 1.2 诊断性

- 失败输出必须包含结构化错误字段：`error.name` / `error.message`（自动化错误还需 `error.code` / `error.layer`）
- 关键执行链路可追踪：trace 具备 `traceVersion`、`runId`、`stepId`、`layer`
- 错误详情默认脱敏有效（不得泄露密码、token、query 中敏感值）

### 1.3 可维护性

- 新站点应优先通过画像配置接入，而非修改核心执行逻辑
- 关键能力回归套件必须通过（见第 3 节）
- 关键文档齐备：`EXTERNAL_CONTRACT.md`、`QUICKSTART_5MIN.md`、`TROUBLESHOOTING.md`、`SITE_PROFILE_GUIDE.md`

## 2. 发布前检查清单

发布前按顺序执行：

1. 依赖安装：`pnpm install`
2. 静态检查：`pnpm lint`
3. 全量测试：`pnpm test`
4. 关键能力回归：`pnpm test:critical`
5. 真实回归（至少一次）：`pnpm smoke:real-sites-cn`
6. 门禁判定：`pnpm smoke:gate:ci`
7. 文档一致性检查（变更说明与对外契约一致）

退出规则：

- 任一步失败即停止，不进入发布动作。

## 3. 关键能力回归固定套件

固定套件入口：

```bash
pnpm test:critical
```

覆盖范围（固定，不随日常波动随意改动）：

- CLI 运行时控制与错误门禁
- 核心 flows 集成链路
- mixed DOM（iframe + shadow）能力
- recovery allow/deny 路由
- 错误脱敏
- smoke gate（含 degrade policy）
- trace 记录关键行为

## 4. 发布后回滚策略

### 4.1 触发条件

满足任一条件即触发回滚评估：

- 发布后出现关键路径不可用（核心 flow 大面积失败）
- smoke gate 连续失败且定位为发布引入
- 出现敏感信息泄露风险或契约破坏

### 4.2 回滚执行步骤

1. 立即停止继续发布，冻结新变更进入。  
2. 回滚到上一个已验证版本（代码与配置同时回滚）。  
3. 重新执行：`pnpm lint`、`pnpm test`、`pnpm test:critical`、`pnpm smoke:gate:ci`。  
4. 记录回滚原因、影响范围、修复计划。  

### 4.3 回滚后复盘输出

- 触发时间与检测信号
- 根因分类（逻辑缺陷 / 配置变更 / 环境波动）
- 防再发动作（测试补充、门禁增强、文档修订）
