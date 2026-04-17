import fs from 'node:fs/promises';
import path from 'node:path';
import { pruneSmokeHistory } from '../smoke/history-retention';
import { cleanupStaleReportFiles } from '../smoke/stale-report-cleanup';

interface CliArgs {
  history: string;
  keepDays?: number;
  keepCount?: number;
  dryRun: boolean;
  deleteStaleReports: boolean;
  deleteStaleReportsConfirm?: string;
}

interface HistoryEntry {
  generatedAt?: string;
  reportPath?: string;
  [key: string]: unknown;
}

const parsePositiveInt = (value: string | undefined, flag: string): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${flag} should be a positive number`);
  }
  return Math.floor(parsed);
};

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};
  let dryRun = false;
  let deleteStaleReports = false;
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current || !current.startsWith('--')) {
      continue;
    }
    if (current === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (current === '--delete-stale-reports') {
      deleteStaleReports = true;
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      continue;
    }
    argsMap[current] = next;
    index += 1;
  }
  const parsed: CliArgs = {
    history: argsMap['--history'] ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-history.json'),
    dryRun,
    deleteStaleReports
  };
  const keepDays = parsePositiveInt(argsMap['--keep-days'], '--keep-days');
  const keepCount = parsePositiveInt(argsMap['--keep-count'], '--keep-count');
  if (keepDays !== undefined) {
    parsed.keepDays = keepDays;
  }
  if (keepCount !== undefined) {
    parsed.keepCount = keepCount;
  }
  const confirm = argsMap['--delete-stale-reports-confirm'];
  if (confirm !== undefined) {
    parsed.deleteStaleReportsConfirm = confirm;
  }
  return parsed;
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
  if (!args.keepCount && !args.keepDays) {
    throw new Error('at least one of --keep-days or --keep-count is required');
  }
  if (args.deleteStaleReports && args.deleteStaleReportsConfirm !== 'YES') {
    throw new Error('deleting stale reports requires --delete-stale-reports-confirm YES');
  }

  const historyPath = path.resolve(process.cwd(), args.history);
  const raw = await fs.readFile(historyPath, 'utf8');
  const payload = parseJson(raw, historyPath);
  const history = Array.isArray(payload) ? payload as HistoryEntry[] : [];

  const retentionOptions: { keepDays?: number; keepCount?: number } = {};
  if (args.keepDays !== undefined) {
    retentionOptions.keepDays = args.keepDays;
  }
  if (args.keepCount !== undefined) {
    retentionOptions.keepCount = args.keepCount;
  }
  const retention = pruneSmokeHistory(history, retentionOptions);

  if (!args.dryRun) {
    await fs.writeFile(historyPath, JSON.stringify(retention.kept, null, 2), 'utf8');
  }
  let cleanupResult = {
    requestedCount: 0,
    removedPaths: [] as string[],
    missingPaths: [] as string[],
    failed: [] as Array<{ path: string; error: string }>
  };
  if (args.deleteStaleReports && !args.dryRun) {
    cleanupResult = await cleanupStaleReportFiles(retention.staleReportPaths);
  }

  process.stdout.write(`Smoke history retention summary (${args.dryRun ? 'dry-run' : 'applied'}):\n`);
  process.stdout.write(`- history: ${historyPath}\n`);
  process.stdout.write(`- originalCount: ${retention.summary.originalCount}\n`);
  process.stdout.write(`- keptCount: ${retention.summary.keptCount}\n`);
  process.stdout.write(`- removedCount: ${retention.summary.removedCount}\n`);
  if (retention.summary.keepDays) {
    process.stdout.write(`- keepDays: ${retention.summary.keepDays}\n`);
  }
  if (retention.summary.keepCount) {
    process.stdout.write(`- keepCount: ${retention.summary.keepCount}\n`);
  }
  if (retention.summary.cutoffIso) {
    process.stdout.write(`- cutoffIso: ${retention.summary.cutoffIso}\n`);
  }
  process.stdout.write(`- staleReportPaths: ${retention.staleReportPaths.length}\n`);
  if (args.deleteStaleReports) {
    process.stdout.write(`- removedStaleReports: ${cleanupResult.removedPaths.length}\n`);
    process.stdout.write(`- missingStaleReports: ${cleanupResult.missingPaths.length}\n`);
    process.stdout.write(`- failedStaleReports: ${cleanupResult.failed.length}\n`);
  }
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
