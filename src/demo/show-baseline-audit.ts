import fs from 'node:fs/promises';
import path from 'node:path';
import type { BaselineAuditEntry } from '../smoke/baseline-audit';

interface CliArgs {
  auditFile: string;
  limit: number;
  json: boolean;
}

const parsePositiveInt = (value: string | undefined): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }
  return Math.floor(parsed);
};

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current || !current.startsWith('--')) {
      continue;
    }
    if (current === '--json') {
      json = true;
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      continue;
    }
    argsMap[current] = next;
    index += 1;
  }
  const limit = parsePositiveInt(argsMap['--limit']) ?? 20;
  return {
    auditFile: argsMap['--audit-file'] ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-baseline-audit.json'),
    limit,
    json
  };
};

const parseJson = (content: string, filePath: string): unknown => {
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  try {
    return JSON.parse(normalized) as unknown;
  } catch {
    throw new Error(`json parse failed: ${filePath}`);
  }
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const auditPath = path.resolve(process.cwd(), args.auditFile);
  let payload: unknown = [];
  try {
    payload = parseJson(await fs.readFile(auditPath, 'utf8'), auditPath);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error;
    }
  }
  const entries = Array.isArray(payload) ? payload as BaselineAuditEntry[] : [];
  const latest = entries.slice(Math.max(0, entries.length - args.limit)).reverse();

  if (args.json) {
    process.stdout.write(JSON.stringify({ total: entries.length, items: latest }, null, 2) + '\n');
    return;
  }

  process.stdout.write(`Baseline audit records: total=${entries.length}, showing=${latest.length}\n`);
  for (const entry of latest) {
    process.stdout.write(
      `- ${entry.updatedAt} source=${entry.source} actor=${entry.actor} reason=${entry.reason} `
      + `from=${entry.from?.runId ?? 'none'} to=${entry.to.runId ?? 'unknown'}\n`
    );
  }
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
