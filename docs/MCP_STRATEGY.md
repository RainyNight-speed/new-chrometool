# MCP 接入评估

本文件用于记录将 new-chrometool 作为 MCP 服务器接入 OpenCode 的建议策略与边界。

## 推荐策略

- 优先本地 MCP：运行环境与浏览器一致，减少远端环境漂移。
- 工具粗粒度：以“任务/流程”为单位暴露工具，避免过多细粒度动作。
- 输入输出稳定：严格的 schema 与版本字段，避免破坏性变更。

## 本地 vs 远程

- 本地：更稳定、权限更清晰，适合开发与内网环境。
- 远程：便于集中化运行，但需要可控浏览器环境与更严格的权限隔离。

## 权限与安全

- 明确文件读写目录白名单与网络访问策略。
- 限制站点范围或加入 allowlist，避免被误用。

## 版本化与兼容

- MCP 输出带 `version` 字段，升级时保留旧字段或提供迁移指南。
- 重大变更通过新工具名或新版本并行。

## 待做

- [x] 选择本地策略并确定首批工具集合。
- [x] 提供最小可用 MCP 服务（`src/mcp-server.ts`）。

## 当前实现（2026-04-17）

- 服务入口：`new-chrometool-mcp`（构建后）或 `pnpm mcp`（开发态）
- 传输方式：stdio
- 工具清单：
  - `run_cli`：透传 `new-chrometool` 的 `snapshot/action/flow` 请求
  - `run_smoke_real_sites_cn`：触发真实站点 smoke 回归
  - `run_smoke_gate_ci`：执行 `ci` 口径 smoke gate
