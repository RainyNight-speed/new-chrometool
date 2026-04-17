# GitHub Release Template

## Title

`v0.1.0 - MCP Preview`

## Release Notes

### Highlights

- Added built-in MCP server support (`new-chrometool-mcp`)
- Added three MCP tools for CLI, smoke run, and smoke gate
- Improved smoke regression performance and restored strict CI gate

### What's Included

- MCP server entry:
  - `pnpm mcp` (dev)
  - `node dist/mcp-server.js` (build output)
- MCP client config example:
  - `mcp.config.example.json`
- Core quality gate:
  - `pnpm test:critical`
  - `pnpm smoke:gate:ci`

### Verification Snapshot

- `pnpm lint` ✅
- `pnpm test:critical` ✅
- `pnpm build` ✅
- `pnpm smoke:gate:ci` ✅

### Known Limitations

- `vue-zh` click path can still be flaky (`ELEMENT_NOT_FOUND`) in smoke statistics
- Wider site coverage is still in progress

### Upgrade / Run

```bash
pnpm install
pnpm build
node dist/mcp-server.js
```

### MCP Client Config Example

Use `mcp.config.example.json` and replace the script path with your absolute local path.
