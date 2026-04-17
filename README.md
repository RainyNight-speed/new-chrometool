# new-chrometool

`new-chrometool` 是一个“让浏览器自动完成任务”的工具包。  
你可以把它理解为：给浏览器配了一个稳定、可回归、可审计的“自动执行助手”。

---

## 这项目是干什么的（给普通用户）

如果你经常做这些重复动作：

- 打开网页
- 搜索关键词
- 点按钮 / 填表单 / 上传文件
- 判断页面有没有成功跳转

那么这个项目可以把这些动作自动化，并且输出“执行证据”和“质量结论”，而不是只告诉你“看起来成功了”。

---

## 技术上怎么做（给开发者）

- 基于 **Chrome DevTools Protocol (CDP)** 直接控制浏览器
- 抽象了稳定动作：`safeClick` / `safeFill` / `safeSelect` / `safeUpload` / `safePress`
- 内置流程层：`login` / `search` / `formSubmission`
- 提供 trace、错误分层、恢复策略与 smoke gate（PASS/WARN/FAIL）
- 已封装 **MCP Server**，可直接接入支持 MCP 的客户端

---

## 适合谁

- 想做网页自动化，但不想从底层 CDP 细节写起的人
- 需要“可持续回归 + 门禁”而不是一次性脚本的团队
- 想把自动化能力通过 MCP 暴露给 AI Agent / 自动化平台的开发者

---

## MCP 现状（可直接用）

已内置 MCP Server 入口：

- 开发运行：`pnpm mcp`
- 构建产物：`dist/mcp-server.js`
- 二进制命令：`new-chrometool-mcp`

当前 MCP 工具：

- `run_cli`：执行 `snapshot/action/flow` 请求（透传 CLI JSON）
- `run_smoke_real_sites_cn`：执行真实站点 smoke 回归
- `run_smoke_gate_ci`：执行 CI 口径 smoke gate

---

## 一分钟快速开始

```bash
pnpm install
pnpm build
node dist/mcp-server.js
```

MCP 客户端配置示例见：`mcp.config.example.json`。

---

## 上传 GitHub 前最小检查

```bash
pnpm lint
pnpm test:critical
pnpm build
pnpm smoke:gate:ci
```

---

## 项目目标（你可以对外这样介绍）

> 我们不是在做“能跑一次”的自动化脚本，  
> 我们在做“可长期维护、可观测、可门禁”的浏览器自动化执行系统。  
> 普通人可以用它省时间，技术团队可以用它保障质量。
