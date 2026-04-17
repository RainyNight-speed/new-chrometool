# 仓库首页优化建议（GitHub About / Topics / Pin）

本文用于快速把仓库首页改成“非技术人员看得懂，技术人员也认可”的状态。

## 1) About 推荐文案

### Description（短描述）

```text
Task-oriented browser automation toolkit with MCP server, smoke regression and quality gates.
```

### Website（可选）

- 如果暂时没有官网，可留空
- 后续可放文档首页或 demo 页

### Topics（建议 8~12 个）

```text
mcp
model-context-protocol
browser-automation
cdp
chrome-devtools-protocol
smoke-test
regression-testing
quality-gate
typescript
ai-agent
```

## 2) Repo Pin 文案（用于个人主页置顶说明）

```text
new-chrometool：一个可观测、可回归、可门禁的浏览器自动化工具链，内置 MCP Server。
```

## 3) README 首屏建议结构

- 一句话价值（省时 + 稳定）
- 适用人群（普通用户 / 开发团队）
- 3 个核心能力（自动化执行 / 质量回归 / MCP 接入）
- 1 分钟快速开始
- 常见问题与排障链接

## 4) 仓库设置建议（上线后）

- 开启 `Issues`
- 开启 `Discussions`（可选）
- 默认分支保护：`main`
  - Require a pull request before merging
  - Require status checks to pass
  - Include administrators（可选）

## 5) 安全与隐私建议

- 公开仓库不要提交本地绝对路径、个人 token、私钥文件
- 使用 noreply 邮箱做公开提交（例如 GitHub noreply）
- 每次发布前跑一次敏感信息扫描（关键字 + 历史记录）
