# 测试矩阵（首批基线）

## 本地固定样例页

当前先落以下本地样例页，作为第一批回归样本：

1. `tests/fixtures/pages/login.html`
2. `tests/fixtures/pages/search.html`
3. `tests/fixtures/pages/form.html`
4. `tests/fixtures/pages/iframe.html`（包含 `iframe-child.html`）
5. `tests/fixtures/pages/shadow.html`
6. `tests/fixtures/pages/modal-validation.html`
7. `tests/fixtures/pages/loading-search.html`
8. `tests/fixtures/pages/search-panel.html`
9. `tests/fixtures/pages/iframe-shadow-media.html`

## 覆盖目标

### 登录页

- 用户名输入框可被语义定位
- 密码输入框可被语义定位
- 提交按钮可被语义定位
- 点击提交后页面提示状态发生变化
- `runLoginFlow` 可完成完整流程

### 搜索页

- 搜索输入框可被语义定位
- 搜索按钮可被语义定位
- 点击后异步结果区域更新
- `runSearchFlow` 可完成完整流程

### 表单提交页

- 输入框、选择框、文件上传可被语义定位
- 点击提交后成功提示出现
- `runFormSubmission` 可完成完整流程

### iframe 页面

- 主页面能识别 iframe 摘要信息
- 子页面包含可交互表单元素
- 同源 iframe 内元素可进入快照与定位链路
- 同源 iframe 内基础交互可通过深度选择器触达

### iframe + shadow + media 组合页

- iframe 内 shadow 输入可通过深度选择器填充
- `waitForState` 的 `media` 条件可从同源 iframe 读取

### shadow DOM 页面

- 快照能识别 shadow host
- shadow root 内包含可交互元素
- shadow 内 `fill/select/upload` 可通过深度选择器执行
- readiness 与 action 对 shadow 元素判断一致

### media / state 等待

- `waitForState` 支持 `media` 条件
- 支持 `ready/playing/paused/ended` 状态判断
- 支持最小播放进度阈值判断

### modal + validation 页面

- 未填必填项时触发 `formError`
- 填写后弹窗可被识别为 `modal`
- 确认后 success 状态出现

### loading + async search 页面

- 触发 loading 状态
- 异步结果更新并可通过 `success` 判断

### search panel 页面

- 初始只有搜索入口按钮
- 点击入口后输入框出现
- `runSearchFlow` 支持 `openSearch`
- 支持全局快捷键打开搜索面板（需显式 `openSearchKeysGlobalEnabled`）
- 默认不发送全局快捷键（禁用时不触发）
- `submitMode: 'pressEnter'` 可完成提交流程

## 当前自动化层级

- 单元测试：定位评分、readiness、等待条件
- 集成测试：flows 基本流程（本地 fixture）
- Demo 验证：CDP 连接、导航、截图、快照采集、网络/console 观察
- 当前本地测试结果：`pnpm test` 31/31 通过

## 真实 JS 页面验收

### 基础站点（2026-04-14）

- 最新报告：`output/real-sites-cn/real-sites-cn-1776161284669.report.json`
- Runoob Search：通过
- MDN zh-CN Search：通过
- Vue zh-CN Search：press 通过，click 偶发失败（输入框未出现）
- 成功率：5/6（click / press 两条路径）
- `adjustedSuccessRate`：1（剔除 `vue-zh` click）
- 失败桶：`ELEMENT_NOT_FOUND`
- blockedSites：无
- 功能与性能汇总：`docs/FEATURES_PERFORMANCE_REPORT.md`

### 扩展站点（2026-04-13，--extra-sites）

- 最新报告：`output/real-sites-cn/real-sites-cn-1776091924562.report.json`
- Bing Search：通过
- Baidu Search：未通过（反爬安全验证命中，`wappass.baidu.com`）
- Sogou Search：未通过（反爬 `antispider` 命中）
- 成功率：7/12（click / press 两条路径，含扩展站点）
- 失败桶：`ELEMENT_NOT_FOUND` / `BOT_CHALLENGE`
- blockedSites：`baidu` / `sogou`
- 稳定性判读使用 `adjustedSuccessRate`，`BOT_CHALLENGE` 仅记录在 `blockedSuccessRate`
- 功能与性能汇总：`docs/FEATURES_PERFORMANCE_REPORT.md`

- 已知不稳定路径：Vue click 作为失败样本保留
- 关键修复来源：Shadow DOM 深度选择器支持、可见命中优先、shadow upload 回退解析、瞬态执行上下文重试
- smoke 产物：
  - `output/real-sites-cn/smoke-baseline.json`
  - `output/real-sites-cn/smoke-history.json`
  - `output/real-sites-cn/smoke-latest.json`
  - `output/real-sites-cn/smoke-compare.json`
  - `output/real-sites-cn/smoke-trend.json`
  - 标准运行入口：`pnpm smoke:real-sites-cn`
  - 基线更新入口：`pnpm smoke:real-sites-cn:update-baseline`
  - 扩展站点入口：`pnpm smoke:real-sites-cn:extra`
  - 扩展站点配置：`smoke-sites-cn.extra.json`
  - 口径说明：`docs/SMOKE_BASELINE.md`
  - 失败聚类字段：`failedPaths` / `failureBuckets` / `flakyPaths`
  - 调整后成功率：`adjustedSuccessRate`（剔除已知不稳定路径）

- 2026-04-10（全功能真实站点）最新报告：`output/real-sites-full/real-sites-full-1775829123563.report.json`
- 成功率：8/8（100%）
- 覆盖：search / login / form / upload / iframe / media
- 用例：Search=Runoob、MDN zh-CN、Vue zh-CN
- 用例：Login=PracticeTestAutomation（模拟账号：student / Password123）
- 用例：Form=Httpbin 表单提交（模拟字段）
- 用例：Upload=Filebin 文件上传（`tests/fixtures/pages/upload.txt`）
- 用例：Iframe=W3Schools 结果页输入填充
- 用例：Media=W3Schools 视频 ready

## 后续补充

后续会增加：

1. iframe / shadow / media 组合场景 fixture
2. React/Vue 示例页
3. 失败原因聚类与稳定性趋势统计
