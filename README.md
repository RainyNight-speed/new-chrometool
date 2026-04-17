# new-chrometool

最后更新：2026-04-17

`new-chrometool` 是一个面向任务的浏览器自动化工具。  
它不只是“把网页点一遍”，而是把**执行、诊断、回归、门禁**做成完整工程链路。

---

## 一句话介绍

- 给普通用户：自动完成重复网页操作，省时间、省人工。
- 给技术团队：提供可观测、可回归、可门禁的自动化执行能力，便于长期维护。

---

## 核心能力

### 1) 自动化执行（Action + Flow）

- 安全动作：`safeClick` / `safeFill` / `safeSelect` / `safeUpload` / `safePress`
- 任务流程：`login` / `search` / `formSubmission`
- 复杂页面支持：Shadow DOM、同源 iframe、组件输入框等

### 2) 质量闭环（Smoke + Gate）

- 回归产物：`latest / history / compare / trend`
- 门禁判定：`PASS / WARN / FAIL`
- 关键回归套件：`pnpm test:critical`

### 3) 可观测与诊断

- Trace 记录（含关键步骤）
- 错误分层与脱敏输出
- 失败聚类字段（便于定位与趋势跟踪）

### 4) MCP 接入

- 已内置 MCP Server，可直接对接支持 MCP 的客户端
- 可把 CLI 能力以工具方式暴露给 Agent/自动化平台

---

## 当前状态（阶段性）

| 项目 | 状态 |
|---|---|
| 严格门禁（`smoke:gate:ci`） | PASS |
| 关键回归（`pnpm test:critical`） | 41/41 通过 |
| 扩展站点测试 | 已接入并持续优化中 |
| 项目阶段 | 试点运行 + 稳定性观察 |

---

## 快速开始

```bash
pnpm install
pnpm build
node dist/mcp-server.js
```

开发态可用：

```bash
pnpm mcp
```

MCP 配置示例见 `mcp.config.example.json`。

---

## 常用命令

```bash
# 本地静态检查
pnpm lint

# 关键能力回归
pnpm test:critical

# 基础 smoke
pnpm smoke:real-sites-cn --concurrency 2

# 扩展站点 smoke
pnpm smoke:real-sites-cn --extra-sites --concurrency 2

# 严格门禁
pnpm smoke:gate:ci
```

---

## 面向不同读者的阅读入口

- 想快速接入：`docs/QUICKSTART_5MIN.md`
- 想看对外能力边界：`docs/EXTERNAL_CONTRACT.md`
- 想写站点画像：`docs/SITE_PROFILE_GUIDE.md`
- 想排障：`docs/TROUBLESHOOTING.md`
- 想看试点门槛与回滚：`docs/PILOT_QUALITY_GATE.md`
- 想看阶段项目报告：`docs/ACCEPTANCE_REPORT.md`

---

## 项目定位

> 这不是一次性脚本仓库。  
> 这是一个可长期维护、可观测、可回归、可门禁的浏览器自动化执行系统。
