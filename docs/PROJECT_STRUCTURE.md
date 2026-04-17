# 项目结构速读

目标：下次修改时不用全量重复阅读，通过结构化入口快速定位改动点。

## 目录速览

- `src/` 核心逻辑
- `tests/` 单元与集成测试 + fixture 页面
- `docs/` 计划、验收与回归口径
- `output/` 实际运行产物（报告、trace 等）
- `package.json` 脚本入口

## src 核心模块

- `src/cdp/`：浏览器连接与 CDP 会话
  - `src/cdp/browser-connector.ts` 连接/启动 Chrome
  - `src/cdp/page-session.ts` 页面动作基座（click/fill/select/upload/press）
- `src/snapshot/`：页面快照与结构化信息
  - `src/snapshot/capture-page-snapshot.ts` 生成可定位快照
- `src/locator/`：定位评分与候选排序
  - `src/locator/find-element.ts` 语义匹配与优先级
- `src/readiness/`：可交互状态判断
  - `src/readiness/evaluate-readiness.ts` readiness 规则
- `src/action/`：安全动作封装（含 recovery/trace）
  - `src/action/safe-*.ts` click/fill/select/upload/press/scroll
- `src/state/`：等待与断言
  - `src/state/wait-for-state.ts` 等待条件
  - `src/state/assert-state.ts` 断言封装
- `src/flows/`：流程模板
  - `src/flows/search-flow.ts` 搜索流程（含回退策略）
  - `src/flows/login-flow.ts` 登录流程
  - `src/flows/form-submission-flow.ts` 表单流程
- `src/recovery/`：失败恢复策略
- `src/trace/`：trace 与报告
- `src/demo/`：演示与真实站点 smoke
  - `src/demo/real-sites-cn.ts` 中国站点 smoke 回归
- `src/cli.ts`：CLI 入口

## tests 结构

- `tests/integration/`：流程与跨模块集成回归
- `tests/fixtures/pages/`：本地样例页面（iframe/shadow/loading/search 等）
- `tests/locator/`：定位评分
- `tests/readiness/`：readiness

## docs 关键文件

- `NEXT_PLAN.md`：计划与阶段边界
- `docs/TEST_MATRIX.md`：回归矩阵与产物列表
- `docs/ACCEPTANCE_REPORT.md`：验收摘要
- `docs/SMOKE_BASELINE.md`：smoke 口径与运行入口
- `docs/MCP_STRATEGY.md`：MCP 接入评估
- `docs/PRODUCTIZATION_PHASES.md`：产品化阶段路线与 DoD
- `docs/STAGE_TASKS.md`：阶段任务池（执行清单）

## 输出产物

- `output/real-sites-cn/*.report.json`：单次 smoke 报告
- `output/real-sites-cn/smoke-*.json`：基线/历史/最新/对比/趋势

## Skill：项目结构速读

用途：快速判断“应该改哪些文件”，避免全量阅读。

1) 先识别需求类型
- 动作/交互问题：看 `src/cdp/page-session.ts` + `src/action/`
- 定位问题：看 `src/snapshot/` + `src/locator/` + `src/readiness/`
- 流程问题：看 `src/flows/` + `tests/integration/`
- 真实站点回归：看 `src/demo/real-sites-cn.ts` + `output/real-sites-cn/`

2) 只读入口
- 先读入口文件，再读依赖层：`flows` -> `action` -> `cdp`
- 涉及语义定位时：`snapshot` + `locator` + `readiness`

3) 改动后必查
- 对应 tests/fixtures 是否需要补样例
- `docs/TEST_MATRIX.md` / `docs/ACCEPTANCE_REPORT.md` 口径是否需要更新

4) 常见陷阱
- 深度选择器 `>>>` 必须在 snapshot/locator/readiness/action 一致
- 全局快捷键需要显式启用，避免误触

## 典型改动路径

- Shadow DOM 动作不一致：`src/cdp/page-session.ts` -> `src/action/safe-*.ts` -> fixture + tests
- 搜索流程不稳定：`src/flows/search-flow.ts` -> `tests/integration/flows.test.ts`
- smoke 统计口径调整：`src/demo/real-sites-cn.ts` -> `docs/SMOKE_BASELINE.md`
