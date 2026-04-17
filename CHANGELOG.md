# Changelog

All notable changes to this project will be documented in this file.

The format is based on Keep a Changelog, and this project follows Semantic Versioning.

## [Unreleased]

### Added

- MCP server entry (`new-chrometool-mcp`) with stdio transport and three tools:
  - `run_cli`
  - `run_smoke_real_sites_cn`
  - `run_smoke_gate_ci`
- MCP runtime script: `pnpm mcp`
- MCP client config example: `mcp.config.example.json`
- Project `README.md` with MCP startup and pre-upload checks

### Changed

- Smoke CI now runs with `--concurrency 2` to improve throughput
- Smoke runner optimized with browser session reuse and controlled site concurrency
- Smoke gate reverted to strict `ci` profile after performance bottleneck fix

### Fixed

- Resolved smoke gate blocking caused by high `averageSiteDurationMs`
- Restored strict CI gate after tuning (`smoke:gate:ci` back to PASS)
