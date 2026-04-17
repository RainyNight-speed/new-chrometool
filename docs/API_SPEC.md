# API 规范（草案）

## 当前阶段

当前仓库已落地首批 SDK 级接口，覆盖：

- 浏览器连接与页面会话
- 页面快照采集
- 语义目标描述与元素定位
- 基础 readiness 判断
- `safeClick` / `safeFill` / `safeSelect` / `safeUpload` / `safePress` / `safeScrollIntoView`
- `waitForState` / `assertState`
- `runLoginFlow` / `runSearchFlow` / `runFormSubmission`

## 低层接口

### `connectBrowser(options)`

连接到已有 Chrome，或启动新的 Chrome 实例。

关键参数：

- `host?: string`
- `port?: number`
- `launch?: boolean`
- `headless?: boolean`
- `chromePath?: string`

返回：`Promise<BrowserSession>`

### `BrowserSession.openPage(url)`

创建页面会话并导航到目标 URL。

返回：`Promise<PageSession>`

### `PageSession.createNetworkObserver()`

创建网络观察器，记录请求开始、完成与失败。

### `PageSession.createConsoleObserver()`

创建 console 观察器，记录页面 console 输出。

### `capturePageSnapshot(page)`

采集页面快照，输出标准化 `PageSnapshot`。

## 中层接口

### `findElementInSnapshot(snapshot, target)`

根据 `TargetDescriptor` 对页面交互元素进行评分排序。

### `waitForState(page, condition, options?)`

等待文本、URL、标题或目标元素状态满足条件。

支持的条件类型：

- `text`（出现/消失）
- `url`
- `title`
- `element`（显示/隐藏）
- `media`（视频就绪/播放/暂停/结束，可选进度阈值）
- `networkIdle`
- `modal`（打开/关闭）
- `formError`
- `success`
- `all` / `any`

### `assertState(page, condition, options?)`

在 `waitForState` 失败时抛出结构化错误。

### `safeClick(page, target, options?)`

安全动作闭环包含：

- 重采样快照
- 语义定位
- readiness 检查
- 真实鼠标点击
- 可选后置状态等待
- trace 记录

返回：`Promise<ActionResult>`

### `safeFill(page, target, value, options?)`

返回：`Promise<ActionResult>`

### `safeSelect(page, target, value, options?)`

返回：`Promise<ActionResult>`

### `safeUpload(page, target, files, options?)`

返回：`Promise<ActionResult>`

### `safePress(page, key, options?)`

返回：`Promise<ActionResult>`

### `safeScrollIntoView(page, target, options?)`

返回：`Promise<ActionResult>`

## 高层接口

### `runLoginFlow(page, input)`

### `runSearchFlow(page, input)`

支持的搜索流程能力：

- 可选 `openSearch`（支持数组），用于先点击搜索入口再暴露输入框
- `openSearchKeys` / `openSearchKeysGlobal` 支持快捷键打开搜索
- `openSearchKeysGlobalEnabled` 默认为 `false`，需要显式开启才会发送全局快捷键
- `openSearchTimeoutMs` 用于等待搜索输入框出现
- `searchUrlTemplate` 可直接跳转搜索页（如 `...?q={query}`）
- `query` 为必填输入（`{ value, target? }`），未提供 `query.target` 时需要 `inputTargets`
- `inputTargets` / `submitTargets` 支持多目标候选（优先可见）
- `submitMode?: 'click' | 'pressEnter' | 'auto'`
- `auto` 模式会先尝试点击提交按钮，遇到定位/交互失败时退回回车提交
- `successTimeoutMs` / `successIntervalMs` 可覆盖成功判定等待窗口

返回：

- `SearchFlowResult`：包含 `inputTarget` / `submitTarget` / `submitMode`、快照摘要，以及诊断信息：
  - `diagnostics.recovery`：恢复尝试摘要
  - `diagnostics.environment`：DOM 复杂度摘要（`frameCount` / `shadowRootCount` / `hasComplexDom`）
  - `diagnostics.bot`：反爬信号摘要（`suspected` / `signalCount` / `signals`）

模板与校验能力（SDK）：

- `createSearchTemplate('cn-complex-dom' | 'cn-antibot-safe')`：生成中文站点高成功率搜索模板（`profile + recovery`）
- `validateSearchProfile(profile)` / `assertValidSearchProfile(profile)`：运行前校验搜索画像配置
- `validateSearchProfileInput(raw)`：用于 JSON 原始输入的结构 + 语义联合校验（适合 CLI/配置预检）

### `runFormSubmission(page, input)`

## CLI 调用

CLI 支持从 `stdin` 或 `--input` 读取 JSON，并输出 JSON 结果。

可选字段：

- `browser`：透传 `connectBrowser` 参数
- `trace`：trace 输出配置
- `networkObserver`：输出网络摘要
- `consoleObserver`：输出 console 条目
- `recovery`：恢复配置（`maxRetries` / `baseDelayMs` / `backoffFactor` / `jitterMs` / `strategies`）

示例：

```bash
new-chrometool --input request.json
cat request.json | new-chrometool
```

### Snapshot

```json
{
  "command": "snapshot",
  "page": { "url": "file:///path/to/page.html" },
  "trace": { "outputDir": "output", "debug": false }
}
```

### Action

```json
{
  "command": "action",
  "action": "safeClick",
  "page": { "url": "file:///path/to/page.html" },
  "target": { "text": "Submit", "role": "button" },
  "waitFor": { "kind": "text", "text": "Success" }
}
```

### Flow

```json
{
  "command": "flow",
  "flow": "login",
  "page": { "url": "file:///path/to/login.html" },
  "input": {
    "username": { "target": { "label": "Email" }, "value": "demo@example.com" },
    "password": { "target": { "label": "Password" }, "value": "password" },
    "submit": { "text": "Log in", "role": "button" },
    "success": { "kind": "text", "text": "Logged in" }
  }
}
```

`flow` 支持：`login` / `search` / `formSubmission`。

输出格式（成功）：

```json
{
  "ok": true,
  "command": "snapshot",
  "result": {},
  "trace": { "runId": "run-...", "outputDir": "output" },
  "network": { "total": 0, "failed": 0 },
  "console": [
    { "type": "log", "text": "...", "timestamp": 0 }
  ]
}
```

补充说明：

- `command` 为 `action` 时会包含 `action` 字段
- `command` 为 `flow` 时会包含 `flow` 字段
- `result` 在 `flow=search` 时返回 `SearchFlowResult`，其余 flow 返回空对象
- `network` / `console` 仅在对应观察器启用时输出

错误输出：

```json
{
  "ok": false,
  "error": {
    "name": "AutomationError",
    "message": "...",
    "code": "...",
    "layer": "wait",
    "details": {}
  }
}
```

## 说明

### 快速使用（脚本调用）

```ts
import { connectBrowser, runSearchFlow } from 'new-chrometool';

const browser = await connectBrowser({ launch: true, headless: true });
const page = await browser.openPage('https://example.com');
await page.navigate('https://example.com');

await runSearchFlow(page, {
  query: { value: 'docs' },
  openSearch: { text: 'Search', role: 'button' },
  inputTargets: [{ placeholder: 'Search' }],
  submitMode: 'auto'
});

await browser.close();
```

提示：如果目标在 Shadow DOM 或同源 iframe 内，选择器可以写成 `host >>> iframe >>> input` 形式（iframe 必须同源）。

### 逻辑梳理

- 快照采集：`capturePageSnapshot` 归一化页面可交互元素（含 Shadow DOM / 同源 iframe）。
- 目标匹配：`findElementInSnapshot` 对 `TargetDescriptor` 评分排序，默认取可见候选。
- 动作执行：`safeClick/safeFill/...` 先做 readiness，再滚动、交互、可选等待。
- 搜索流程：可选 `openSearch` 打开入口，等待可见输入框，再 `safeFill` 与提交。
- 容错策略：`submitMode: 'auto'` 先点提交，失败回退 `Enter`。

### `ActionResult` 结构

- `action`: 动作名（如 `safeClick`）
- `target` / `selector`: 目标描述与最终定位到的 selector
- `match` / `candidates`: 命中元素与候选（仅 debug 模式输出候选）
- `readiness`: readiness 评估结果
- `waitFor` / `waitResult`: 后置等待条件与结果
- `recovery`: 恢复摘要（`attempts` / `recovered` / `totalWaitMs` / `lastErrorCode` / `strategiesUsed`）
- `details`: 动作特有信息（如 `valueLength`、`fileCount`、`key`）

更多细节请参考 `src/` 下对应模块实现与 `docs/ERROR_MODEL.md`。


## Search Profile ?? CLI

- `pnpm search:profile:validate`??? `smoke-sites-cn.extra.json` ?????? `profile` ???
- ?????`--profile <path>`??? profile ????`--sites-file <path>`?????????`--schema <path>`??? `search-profile.schema.json`??
