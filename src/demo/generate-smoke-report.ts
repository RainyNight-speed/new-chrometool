import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildSmokeRegressionReport,
  renderSmokeRegressionReportMarkdown
} from '../smoke/smoke-report';
import {
  parseSmokeGateThresholdConfig,
  resolveSmokeGateThresholdsByProfile
} from '../smoke/smoke-gate-config';

interface CliArgs {
  latest: string;
  compare: string;
  trend: string;
  templates: string;
  thresholdConfig?: string;
  thresholdProfile?: string;
  allowBuckets?: string[];
  outputJson: string;
  outputMarkdown: string;
}

const parseList = (value: string | undefined): string[] | undefined => {
  if (!value) {
    return undefined;
  }
  const values = value.split(',').map((item) => item.trim()).filter(Boolean);
  return values.length > 0 ? values : undefined;
};

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current || !current.startsWith('--')) {
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      argsMap[current] = 'true';
      continue;
    }
    argsMap[current] = next;
    index += 1;
  }

  const parsed: CliArgs = {
    latest: argsMap['--latest'] ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-latest.json'),
    compare: argsMap['--compare'] ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-compare.json'),
    trend: argsMap['--trend'] ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-trend.json'),
    templates: argsMap['--templates']
      ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-template-suggestions.json'),
    outputJson: argsMap['--output-json']
      ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-report.json'),
    outputMarkdown: argsMap['--output-markdown']
      ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-report.md')
  };
  const thresholdConfig = argsMap['--threshold-config'];
  const thresholdProfile = argsMap['--threshold-profile'];
  if (thresholdConfig) {
    parsed.thresholdConfig = thresholdConfig;
  }
  if (thresholdProfile) {
    parsed.thresholdProfile = thresholdProfile;
  }
  const allowBuckets = parseList(argsMap['--allow-buckets']);
  if (allowBuckets) {
    parsed.allowBuckets = allowBuckets;
  }
  if (parsed.thresholdProfile && !parsed.thresholdConfig) {
    throw new Error('--threshold-profile requires --threshold-config');
  }
  return parsed;
};

const parseJson = (content: string, filePath: string): unknown => {
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  try {
    return JSON.parse(normalized) as unknown;
  } catch {
    throw new Error(`Failed to parse json: ${filePath}`);
  }
};

const readJsonRequired = async (filePath: string): Promise<unknown> => {
  const resolved = path.resolve(process.cwd(), filePath);
  const raw = await fs.readFile(resolved, 'utf8');
  return parseJson(raw, resolved);
};

const readJsonIfExists = async (filePath: string): Promise<unknown | undefined> => {
  const resolved = path.resolve(process.cwd(), filePath);
  try {
    const raw = await fs.readFile(resolved, 'utf8');
    return parseJson(raw, resolved);
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const latest = await readJsonRequired(args.latest);
  const compare = await readJsonIfExists(args.compare);
  const trend = await readJsonIfExists(args.trend);
  const templates = await readJsonIfExists(args.templates);

  let thresholds;
  if (args.thresholdConfig) {
    const configRaw = await readJsonRequired(args.thresholdConfig);
    const config = parseSmokeGateThresholdConfig(configRaw);
    thresholds = resolveSmokeGateThresholdsByProfile(config, args.thresholdProfile);
  }

  const reportInput: Parameters<typeof buildSmokeRegressionReport>[0] = {
    latest
  };
  if (compare !== undefined) {
    reportInput.compare = compare;
  }
  if (trend !== undefined) {
    reportInput.trend = trend;
  }
  if (templates !== undefined) {
    reportInput.templateSuggestions = templates;
  }
  if (thresholds) {
    reportInput.thresholds = thresholds;
  }
  if (args.allowBuckets) {
    reportInput.allowBuckets = args.allowBuckets;
  }
  if (args.thresholdProfile) {
    reportInput.profile = args.thresholdProfile;
  }
  const report = buildSmokeRegressionReport(reportInput);

  const markdown = renderSmokeRegressionReportMarkdown(report);
  const outputJsonPath = path.resolve(process.cwd(), args.outputJson);
  const outputMarkdownPath = path.resolve(process.cwd(), args.outputMarkdown);
  await fs.mkdir(path.dirname(outputJsonPath), { recursive: true });
  await fs.mkdir(path.dirname(outputMarkdownPath), { recursive: true });
  await fs.writeFile(outputJsonPath, JSON.stringify(report, null, 2), 'utf8');
  await fs.writeFile(outputMarkdownPath, markdown, 'utf8');

  process.stdout.write(`Smoke report generated: ${outputJsonPath}\n`);
  process.stdout.write(`Smoke report markdown: ${outputMarkdownPath}\n`);
  process.stdout.write(`- gate=${report.gate.pass ? 'PASS' : 'FAIL'}, failedChecks=${report.gate.failedChecks.length}\n`);
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
