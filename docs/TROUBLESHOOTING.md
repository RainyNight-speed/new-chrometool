# 常见问题排查手册（10 个高频问题）

更新时间：2026-04-17

适用范围：`new-chrometool` 的 SDK、CLI、smoke 回归与 gate 判定。

## 1) 运行 CLI 报错：`No input provided`

原因：既没有 `--input`，也没有通过 stdin 传入 JSON。

处理：

```bash
pnpm tsx src/cli.ts --input request.json --pretty
```

或：

```bash
cat request.json | pnpm tsx src/cli.ts --pretty
```

## 2) 运行 gate 报错：`latest file not found or invalid`

原因：还没有生成 `smoke-latest.json`。

处理顺序：

```bash
pnpm smoke:real-sites-cn
pnpm smoke:gate:ci
```

## 3) gate 结果是 `FAIL`，但想先观察趋势

原因：当前阈值是阻断模式。

处理：切换降级模式（仅用于波动期或观察窗口）：

```bash
pnpm smoke:gate:ci:degrade:warn
pnpm smoke:gate:ci:degrade:observe
```

说明：`warn/observe` 不适合作为长期主干阻断策略。

## 4) `pnpm test` 偶发超时（尤其集成测试）

原因：页面加载、网络或环境瞬时抖动。

处理：

1. 先重跑一次同一测试文件确认是否偶发。  
2. 若持续复现，检查对应 fixture 与等待条件（`waitFor`/`successTimeoutMs`）。

## 5) 搜索流程报 `ELEMENT_NOT_FOUND`

原因：目标站点输入框/提交按钮选择器不匹配，或 DOM 打开步骤不完整。

处理建议：

- 优先补 `inputTargets` 与 `submitTargets` 的候选。
- 若需先打开搜索框，补 `openSearch` / `openSearchKeys`。
- 若站点支持 URL 直达，优先启用 `searchUrlTemplate` + `directNavigatePreferred`。

## 6) SearchProfile 校验失败

原因：画像字段结构或语义不满足校验器约束。

处理：

```bash
pnpm search:profile:validate -- --sites-file smoke-sites-cn.extra.json --schema search-profile.schema.json
```

也可验证单个 profile：

```bash
pnpm search:profile:validate -- --profile path/to/profile.json --schema search-profile.schema.json
```

## 7) 扩展站点没有生效

原因：未开启 `--extra-sites`，或站点配置 `enabled: false`。

处理：

```bash
pnpm smoke:real-sites-cn:extra
```

并检查 `smoke-sites-cn.extra.json` 中对应站点：

- `enabled: true`
- `id` 不重复

## 8) CLI 输出缺少 `network` 或 `console`

原因：观察器默认关闭。

处理：在输入 JSON 中显式打开：

```json
{
  "networkObserver": true,
  "consoleObserver": true
}
```

## 9) 报错细节里看不到原始 token/password

原因：错误详情默认启用了敏感信息脱敏（安全设计）。

处理：

- 这是预期行为，不建议关闭。
- 调试时应通过 trace、layer、error code 和恢复摘要定位，而不是依赖明文凭据。

## 10) 想更新 baseline，但不确定是否该更新

建议流程：

1. 先看 `smoke-compare.json` 与 `smoke-trend.json`。  
2. 如果失败主要来自临时反爬波动，不要立刻更新 baseline。  
3. 仅在行为变化被确认是“预期变更”时执行：

```bash
pnpm smoke:real-sites-cn:update-baseline
```

