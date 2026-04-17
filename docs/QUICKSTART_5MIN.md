# 5 分钟快速接入（试点版）

更新时间：2026-04-17

本指南目标：在 5 分钟内跑通 3 件事。

1. SDK 最小调用（AI Agent 常用路径）
2. CLI 最小调用（团队脚本化路径）
3. 团队回归最小门禁（smoke + gate）

## 0. 前置条件（约 1 分钟）

- Node.js `>=22`
- pnpm `9.15.2`
- 本地可用 Chrome（项目会自动拉起 headless）

安装依赖：

```bash
pnpm install
```

## 1. SDK 最小调用（约 2 分钟）

新建临时文件 `examples/quickstart-sdk.ts`：

```ts
import { connectBrowser, runSearchFlow } from 'new-chrometool';

const main = async () => {
  const browser = await connectBrowser({ launch: true, headless: true });
  const page = await browser.openPage('https://www.runoob.com/');
  await page.navigate('https://www.runoob.com/');

  const result = await runSearchFlow(page, {
    query: { value: 'TypeScript' },
    openSearch: { text: '搜索', role: 'button' },
    inputTargets: [{ placeholder: '搜索...' }, { role: 'searchbox' }],
    submitMode: 'auto'
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

运行：

```bash
pnpm tsx examples/quickstart-sdk.ts
```

成功标志：

- 控制台输出 `SearchFlowResult` JSON
- 包含 `submitMode` 字段

## 2. CLI 最小调用（约 1 分钟）

新建 `request.json`：

```json
{
  "command": "snapshot",
  "page": { "url": "https://www.runoob.com/" },
  "networkObserver": true
}
```

运行：

```bash
pnpm tsx src/cli.ts --input request.json --pretty
```

成功标志：

- 输出 `ok: true`
- 输出 `command: "snapshot"`
- 输出 `result` 与 `trace`

## 3. 团队回归最小门禁（约 2 分钟）

先跑 smoke：

```bash
pnpm smoke:real-sites-cn
```

再跑门禁：

```bash
pnpm smoke:gate:ci
```

如果你处于反爬波动窗口，可改为 warn/observe 降级模式：

```bash
pnpm smoke:gate:ci:degrade:warn
pnpm smoke:gate:ci:degrade:observe
```

成功标志：

- 产物生成在 `output/real-sites-cn/`
- gate 输出 `PASS` 或 `WARN/FAIL` 明确结论

## 常见失败与处理

- `No input provided`：CLI 没给 `--input` 且没有 stdin，补上 `--input request.json`。
- `latest file not found or invalid`：先执行 `pnpm smoke:real-sites-cn` 再执行 gate。
- 集成测试偶发超时：重跑一次 `pnpm test`，若持续复现再看对应 fixture 页面状态。

## 下一步

- 查看门禁策略矩阵：`docs/SMOKE_GATE_PROFILE_MATRIX.md`
- 查看基线与趋势口径：`docs/SMOKE_BASELINE.md`
- 查看对外契约：`docs/EXTERNAL_CONTRACT.md`

