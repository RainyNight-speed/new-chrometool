# new-chrometool 阶段项目报告

> 报告日期：2026-04-17  
> 报告范围：阶段验收 + 试点上线状态

---

## 0. 一页总览（先看这里）

### 0.1 当前状态

| 维度 | 结论 |
|---|---|
| 项目状态 | 可进入持续试点 |
| 质量门禁 | 严格门禁 `smoke:gate:ci` 已通过 |
| 主要风险 | Vue zh-CN click 路径偶发 flaky |
| 下一阶段 | 稳定性巩固 + 覆盖扩展 |

### 0.2 关键数据（最新）

数据源：`output/real-sites-cn/smoke-latest.json`（runId=`real-sites-cn-1776398054693`）

| 指标 | 数值 |
|---|---:|
| totalSites | 3 |
| totalPaths | 6 |
| successRate | 0.83 |
| adjustedSuccessRate | 1 |
| averageSiteDurationMs | 4524 |
| blockedRate | 0 |
| smoke gate（ci） | PASS |

---

## 1. 项目目标（我们要解决什么问题）

### 1.1 业务目标

- 减少人工网页操作成本。
- 提高重复流程执行一致性。
- 支撑对外试点与团队化使用。

### 1.2 技术目标

- 构建稳定动作层（safeClick/safeFill/safePress 等）。
- 构建流程层（login/search/formSubmission）。
- 建立质量闭环（smoke + gate + baseline + trend + CI）。
- 通过 MCP 对外暴露能力，支持 Agent 集成。

---

## 2. 本阶段完成了什么（交付结果）

### 2.1 已交付能力

- 浏览器连接、页面会话、快照、语义定位。
- readiness 判断、等待/断言、恢复机制。
- 登录/搜索/表单三类流程模板。
- trace、错误分层、脱敏策略。
- smoke 回归链路（latest/history/compare/trend）。
- CI 门禁与报告归档。
- MCP Server（stdio）与工具封装。

### 2.2 完成度评估

| 模块 | 状态 | 说明 |
|---|---|---|
| 可观测执行 SDK | 完成 | trace + recoverable |
| 中文站点模板能力 | 完成 | complex DOM + 反爬口径 |
| 回归与基线服务 | 完成 | gate/profile/report/history |
| 产品化文档收口 | 完成 | 契约、接入、排障、回滚 |
| 试点稳定性观察 | 进行中 | 多轮观测与扩展覆盖 |

---

## 3. 质量怎么样（验证与门禁）

### 3.1 测试结果

| 项目 | 命令 | 结果 |
|---|---|---|
| 全量测试 | `pnpm test` | 30/30 files，106/106 tests 通过 |
| 关键回归 | `pnpm test:critical` | 8/8 files，41/41 tests 通过 |
| 静态检查 | `pnpm lint` | 通过 |
| 构建 | `pnpm build` | 通过 |

### 3.2 门禁结果

| 门禁项 | 结果 | 解释 |
|---|---|---|
| `pnpm smoke:gate:ci` | PASS | 当前可阻断质量门禁可用 |
| `maxAverageSiteDurationMs` | 4524 <= 30000 | 性能瓶颈已恢复阈值内 |

### 3.3 里程碑变化（核心）

| 时间 | 事件 | 结果 |
|---|---|---|
| 2026-04-17（早） | 性能门禁阻断 | 平均耗时超阈值 |
| 2026-04-17（中） | 性能优化与并发策略调整 | 指标显著下降 |
| 2026-04-17（晚） | 回切严格门禁 | `smoke:gate:ci` 恢复 PASS |

### 3.4 扩展站点测试（本轮新增）

执行命令：

```bash
pnpm smoke:real-sites-cn --extra-sites --limit 12 --concurrency 2
```

报告文件：`output/real-sites-cn/real-sites-cn-1776404304816.report.json`

| 指标 | 数值 |
|---|---:|
| totalSites | 12 |
| totalPaths | 24 |
| successRate | 0.54 |
| adjustedSuccessRate | 0.57 |
| blockedRate | 0.1667 |
| averageSiteDurationMs | 19931 |

扩展测试结论：

- 扩展站点集显著增加了真实环境复杂度，门禁从“性能问题”转为“失败类型结构问题”。
- 主要失败层为 `wait`（10/11），主要失败桶为 `TIMEOUT` 与 `BOT_CHALLENGE`。
- 该结果用于“覆盖扩展诊断”，不替代当前基线门禁口径。

---

## 4. 还存在哪些问题（风险与边界）

### 4.1 已知问题

| 问题 | 影响 | 状态 |
|---|---|---|
| Vue zh-CN click 偶发 `ELEMENT_NOT_FOUND` | 影响原始成功率，不影响 adjusted 口径 | 已标记 flaky，持续观察 |
| 覆盖站点类型仍偏少 | 影响对外推能力 | 持续扩展中 |

### 4.2 明确边界（非承诺项）

- 不承诺绕过所有反爬机制。
- 不承诺跨域 iframe 的通用破解。
- flaky 路径不作为稳定 SLA 承诺项。

---

## 5. 下一阶段怎么做（可执行计划）

| 优先级 | 行动项 | 验收标准 |
|---|---|---|
| P0 | 扩展站点覆盖并分层统计 | 覆盖增加后门禁仍稳定可判定 |
| P0 | 增强恢复策略统计聚类 | 可输出策略命中率与收益分析 |
| P1 | 增加网络/日志开关性能剖析 | 形成耗时分解报告 |
| P1 | 增补 iframe + shadow + media 组合回归 | 形成固定回归用例 |

---

## 6. 结论（给决策者）

- 项目已达到“工程可用 + 试点可运行”阶段目标。
- 当前版本可持续用于试点，质量与风险可控。
- 下一阶段应聚焦“稳定性巩固 + 覆盖扩展”，不建议大规模重构。

---

## 附录：关键资料索引

### A. 文档

- `docs/EXTERNAL_CONTRACT.md`
- `docs/QUICKSTART_5MIN.md`
- `docs/TROUBLESHOOTING.md`
- `docs/SITE_PROFILE_GUIDE.md`
- `docs/PILOT_QUALITY_GATE.md`

### B. 数据

- `output/real-sites-cn/smoke-latest.json`
- `output/real-sites-cn/smoke-compare.json`
- `output/real-sites-cn/smoke-trend.json`
- `output/real-sites-cn/smoke-history.json`
