# 站点画像编写指南（SearchProfile）

更新时间：2026-04-17

目标：让新增同类站点尽量通过“配置接入”完成，不改核心执行逻辑。

## 1. 放置位置与文件

- 建议把增量站点放到 `smoke-sites-cn.extra.json`
- 每个站点对象至少包含：
  - `id`
  - `name`
  - `url`
  - `keyword`
  - `difficulty`
  - `enabled`
  - `profile`
  - `waitFor`

## 2. 最小可用画像（建议起步）

优先使用可复用的“直达搜索 URL + 最少目标集”：

```json
{
  "id": "example-site",
  "name": "Example Search",
  "url": "https://example.com/",
  "keyword": "OpenAI",
  "difficulty": "easy",
  "enabled": true,
  "batch": "extra-1",
  "profile": {
    "directNavigatePreferred": true,
    "directNavigateOnly": true,
    "directNavigateOnMissingInput": true,
    "inputTargets": [
      { "role": "textbox" },
      { "role": "searchbox" }
    ],
    "submitTargets": [
      { "selector": "button[type=\"submit\"]" },
      { "role": "button" }
    ],
    "submitMode": "auto",
    "searchUrlTemplate": "https://example.com/search?q={query}"
  },
  "waitFor": [
    { "kind": "url", "url": "q=" }
  ]
}
```

## 3. 画像字段编写原则

### 3.1 `inputTargets` / `submitTargets`

- 先放最稳定的 `selector`，再放语义回退（`role` / `text` / `label`）。
- 候选数量保持精简，避免过多低质量匹配导致误命中。

### 3.2 `submitMode`

- 推荐 `auto`：先点提交，失败时回退 Enter。
- 若站点按钮经常不可交互，可直接用 `pressEnter`。

### 3.3 `searchUrlTemplate`

- 推荐提供，提升稳定性与速度。
- 必须包含 `{query}` 占位符。

### 3.4 `directNavigate*` 三件套

- `directNavigatePreferred`: 优先直达搜索 URL
- `directNavigateOnly`: 只走直达路径
- `directNavigateOnMissingInput`: 输入框缺失时也允许直达

建议：若站点搜索 URL 稳定，三者都设为 `true`。

### 3.5 `waitFor`

- 建议优先 `url` 条件（如 `q=`、`keyword=`）。
- 可叠加 `title` / `text`，但应避免过窄文本导致误判失败。

## 4. 复杂页面的增强写法

### 4.1 入口先展开再输入

当页面默认隐藏搜索框时，补：

- `openSearch`
- `openSearchKeys`
- `openSearchTimeoutMs`

### 4.2 组件型下拉/联想

当输入后必须点 option 才生效时，补：

- `inputComboboxTargets`
- `inputOptionTargets`
- `inputOptionPanelSelectors`

## 5. 画像校验与回归

提交前至少做 2 步：

1) 结构/语义校验

```bash
pnpm search:profile:validate -- --sites-file smoke-sites-cn.extra.json --schema search-profile.schema.json
```

2) 真实回归（扩展站点）

```bash
pnpm smoke:real-sites-cn:extra
```

可选门禁：

```bash
pnpm smoke:gate:ci
```

## 6. 常见反模式（避免）

- 只写一个脆弱 selector，没有语义回退。
- `waitFor` 依赖瞬时文本，导致偶发误判。
- 没有 `searchUrlTemplate` 还把 `directNavigateOnly` 设为 `true`。
- 未校验就直接提交大批量站点画像。

## 7. 维护建议

- 新增站点先 `enabled: false` 小范围验证，稳定后再打开。
- 同批站点加 `batch` 字段，便于分批执行与定位问题。
- 优先复用已有模板思路（`cn-complex-dom` / `cn-antibot-safe` / `cn-component-combobox`）。

