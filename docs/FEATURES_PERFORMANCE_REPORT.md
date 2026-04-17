# 功能与性能报告

数据来源：`output/real-sites-cn/smoke-trend.json` 与 `output/real-sites-cn/smoke-latest.json`。

## 功能整合概览

- 浏览器连接、页面导航、截图、网络/console 观察
- 页面快照、语义定位、readiness 判定
- 安全动作：`safeClick` / `safeFill` / `safeSelect` / `safeUpload` / `safePress` / `safeScrollIntoView`
- Flow 模板：登录、搜索、表单提交（支持回退策略）
- Shadow DOM 深度选择器 `>>>` 一致贯通
- 同源 iframe 基础穿透与元素发现
- `waitForState`：`text` / `url` / `title` / `element` / `networkIdle` / `modal` / `formError` / `success` / `media` / `all` / `any`
- smoke 基线/历史/最新/对比/趋势产物
- 失败聚类与 `BOT_CHALLENGE` 阻断统计

## 性能与稳定性概览（最近 5 次）

- 运行样本：5 次（`real-sites-cn-1776088007927` ~ `real-sites-cn-1776161284669`）
- 成功率：0.58（min=0.50 / max=0.83）
- `adjustedSuccessRate`：0.66（min=0.56 / max=1.00）
- `blockedSuccessRate`：0.20（min=0 / max=1；最新一次无 BOT_CHALLENGE）
- 平均站点耗时：9.1s ~ 25.0s，均值约 19.4s
- 失败站点数：1~3（最近一次仅 `vue-zh` click 失败，前序包含 `baidu` / `sogou` 阻断）

## 失败桶与趋势

- 主要失败桶：`ELEMENT_NOT_FOUND`（`vue-zh` click，标记为 flaky）
- `BOT_CHALLENGE`：最新一次为 0，但历史样本仍记录（`baidu` / `sogou`）
- 解释规则：稳定性判读以 `adjustedSuccessRate` 为准，`BOT_CHALLENGE` 单独跟踪

## 备注

- 最近一次样本为基础站点（3 站点 / 6 路径），与含扩展站点运行不完全可比。
- 真实站点回归受反爬策略影响，`blockedSites` 不参与稳定性评价。
- 详细口径见 `docs/SMOKE_BASELINE.md`。
