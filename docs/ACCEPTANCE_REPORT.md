# 验收报告（持续更新）

## 验收范围

- 连接浏览器、页面会话、基础导航
- 页面快照与语义定位
- readiness 判断与安全动作
- 等待/断言与恢复机制
- 登录、搜索、表单提交三类流程模板
- trace 记录与报告输出

## 测试样例

- `tests/fixtures/pages/login.html`
- `tests/fixtures/pages/search.html`
- `tests/fixtures/pages/form.html`
- `tests/fixtures/pages/iframe.html`
- `tests/fixtures/pages/shadow.html`

## 结果摘要

- 本地测试：`pnpm test` 30/30 files、106/106 tests 通过（2026-04-17）
- flows 集成测试已启用（本地 fixture，含全局快捷键启用/禁用回归）
- Shadow DOM / 同源 iframe / `media` 状态等待相关能力已纳入回归
- 关键能力固定回归：`pnpm test:critical` 8/8 files、41/41 tests 通过（2026-04-17）
- 构建与测试通过：执行 `pnpm lint` + `pnpm test` 均通过
- 产品化文档闭环已完成：
  - `docs/EXTERNAL_CONTRACT.md`
  - `docs/QUICKSTART_5MIN.md`
  - `docs/TROUBLESHOOTING.md`
  - `docs/SITE_PROFILE_GUIDE.md`
  - `docs/PILOT_QUALITY_GATE.md`

## 真实 JS 页面验收（2026-04-14，基础站点）

- 最新报告：`output/real-sites-cn/real-sites-cn-1776161284669.report.json`
- Runoob Search：通过
- MDN zh-CN Search：通过
- Vue zh-CN Search：press 通过，click 偶发失败（输入框未出现，`ELEMENT_NOT_FOUND`）
- 成功率：5/6（click / press 两条路径）
- `adjustedSuccessRate`：1（剔除 `vue-zh` click）
- 功能与性能汇总：`docs/FEATURES_PERFORMANCE_REPORT.md`

### 扩展站点（2026-04-13，--extra-sites）

- 最新报告：`output/real-sites-cn/real-sites-cn-1776091924562.report.json`
- Bing Search：通过
- Baidu Search：未通过（反爬安全验证命中，`wappass.baidu.com`）
- Sogou Search：未通过（反爬 `antispider` 命中）
- blockedSites：`baidu` / `sogou`
- 成功率：7/12（click / press 两条路径，含扩展站点）
- 稳定性判读使用 `adjustedSuccessRate`，`BOT_CHALLENGE` 仅记录在 `blockedSuccessRate`

- smoke 产物：
  - 基线：`output/real-sites-cn/smoke-baseline.json`（只在首次生成）
  - 历史：`output/real-sites-cn/smoke-history.json`（每次追加）
  - 最新：`output/real-sites-cn/smoke-latest.json`
  - 对比：`output/real-sites-cn/smoke-compare.json`
  - 趋势：`output/real-sites-cn/smoke-trend.json`
  - 标准运行入口：`pnpm smoke:real-sites-cn`
  - 基线更新入口：`pnpm smoke:real-sites-cn:update-baseline`
  - 扩展站点入口：`pnpm smoke:real-sites-cn:extra`
  - 扩展站点配置：`smoke-sites-cn.extra.json`
  - 口径说明：`docs/SMOKE_BASELINE.md`
  - 失败聚类字段：`failedPaths` / `failureBuckets` / `flakyPaths`
  - 调整后成功率：`adjustedSuccessRate`（剔除已知不稳定路径）
  - 结构摘要：`smoke-latest.json` 含 `results[].paths[].trace` 与 `network`，用于定位单条路径证据
- 关键修复：
  - Shadow DOM 深度选择器贯通到快照 / 交互 / readiness
  - 等待“可见命中”优先，避免隐藏搜索输入框误判
  - Shadow DOM 文件上传增加 CDP nodeId 回退解析
- `PageSession.evaluate()` 增加执行上下文瞬态失败自动重试
- `waitForState()` 新增 `media` 条件，为任务级等待模型打基础
- Search flow 已可直接复用 smoke 画像配置（多入口/目标/快捷键/URL 模板）
- 全局快捷键打开搜索入口需显式启用（`openSearchKeysGlobalEnabled`）以降低误触
- iframe 深度点击增加 frame 坐标补偿，避免点击偏移

## 真实站点全功能验收（2026-04-10）

- 最新报告：`output/real-sites-full/real-sites-full-1775829123563.report.json`
- 总用例数：8
- 成功率：8/8（100%）
- 覆盖能力：search / login / form / upload / iframe / media
- 用例：Search=Runoob、MDN zh-CN、Vue zh-CN
- 用例：Login=PracticeTestAutomation（模拟账号：student / Password123）
- 用例：Form=Httpbin 表单提交（模拟字段）
- 用例：Upload=Filebin 文件上传（`tests/fixtures/pages/upload.txt`）
- 用例：Iframe=W3Schools 结果页输入填充
- 用例：Media=W3Schools 视频 ready

## 当前结论

- 阶段 0~4 的文档与工程闭环已落地
- 本地 fixture、真实搜索站点、Shadow DOM / iframe / media 基础能力已经形成第一轮可用闭环
- 项目当前进入“试点准入与持续回归”阶段，可按 `docs/PILOT_QUALITY_GATE.md` 执行上线前门槛与回滚策略

## 试点运行闭环（2026-04-17）

- 执行：`pnpm smoke:real-sites-cn`
- 报告：`output/real-sites-cn/real-sites-cn-1776396538159.report.json`
- 执行：`pnpm smoke:gate:ci`
- 结果：`FAIL`
- 失败项：`maxAverageSiteDurationMs`（actual `75822` > threshold `30000`）
- 其余 gate 检查项全部通过（覆盖、成功率、复杂 DOM、反爬与恢复相关指标均通过）
- 降级模式补充验证：
  - `pnpm smoke:gate:ci:degrade:warn` => `FAIL`（同样阻断于 `maxAverageSiteDurationMs`）
  - `pnpm smoke:gate:ci:degrade:observe` => `WARN`（非阻断）

结论：

- 原阻断瓶颈 `maxAverageSiteDurationMs` 已完成修复并通过严格门禁验证。
- 当前阶段重点转为“连续多轮稳定性观察 + 站点覆盖扩展”。

## 快速上线策略回切（2026-04-17）

- 性能优化后重新执行：`pnpm smoke:real-sites-cn`（报告：`output/real-sites-cn/real-sites-cn-1776397610941.report.json`）
- 门禁复核结果：`pnpm smoke:gate:ci` => `PASS`（`averageSiteDurationMs=6090`，阈值 `<=30000`）
- 已撤销临时 observe 阻断策略，CI 阻断门禁回切为 `pnpm smoke:gate:ci`

## 已知不稳定路径（作为失败样本保留）

- Vue zh-CN Search：click 路径偶发输入框未出现（`ELEMENT_NOT_FOUND`），保留在 smoke 统计中

## 待补充项

- 失败恢复策略统计与聚类
- 网络与日志开关带来的性能开销
- iframe / shadow DOM / media 组合专项回归用例
- flow 画像抽象与长任务编排能力
- 更广站点类型的 smoke 覆盖与稳定性统计
