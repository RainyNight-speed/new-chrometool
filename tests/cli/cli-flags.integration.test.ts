import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const projectRoot = path.resolve(__dirname, '..', '..');
const tsxCliPath = path.join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const runCli = (args: string[]) => {
  return spawnSync(process.execPath, [tsxCliPath, 'src/cli.ts', ...args], {
    cwd: projectRoot,
    encoding: 'utf8'
  });
};

describe('cli flags integration', () => {
  it('prints help with trace control flags', () => {
    const result = runCli(['--help']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('--trace-level minimal|debug');
    expect(result.stdout).toContain('--fail-on-unknown-error');
  });

  it('fails fast when trace-level is invalid', () => {
    const result = runCli(['--trace-level', 'verbose']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid --trace-level value');
  });
});
