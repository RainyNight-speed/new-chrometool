import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_SMOKE_GATE_THRESHOLDS,
  evaluateSmokeGate,
  type EvaluateSmokeGateInput,
  type SmokeGateThresholds
} from '../smoke/smoke-gate';
import {
  applySmokeGateDegradeMode,
  parseSmokeGateDegradeMode,
  type SmokeGateDegradeMode
} from '../smoke/smoke-gate-degrade-policy';
import {
  mergeSmokeGateThresholds,
  parseSmokeGateThresholdConfig,
  resolveSmokeGateThresholdsByProfile
} from '../smoke/smoke-gate-config';

interface CliArgs {
  latest: string;
  compare?: string;
  trend?: string;
  thresholdConfig?: string;
  thresholdProfile?: string;
  degradeMode?: SmokeGateDegradeMode;
  allowBuckets?: string[];
  json: boolean;
  thresholds: Partial<SmokeGateThresholds>;
}

const parseNumber = (value: string | undefined, flag: string): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid number for ${flag}: ${value}`);
  }
  return parsed;
};

const parseList = (value: string | undefined): string[] | undefined => {
  if (!value) {
    return undefined;
  }
  const values = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return values.length > 0 ? values : undefined;
};

const parseKeyValueNumberMap = (
  value: string | undefined,
  flag: string,
  validator: (num: number) => boolean
): Record<string, number> | undefined => {
  if (!value) {
    return undefined;
  }
  const result: Record<string, number> = {};
  const pairs = value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
  for (const pair of pairs) {
    const separatorIndex = pair.indexOf('=');
    if (separatorIndex <= 0 || separatorIndex === pair.length - 1) {
      throw new Error(`Invalid map item for ${flag}: ${pair}`);
    }
    const key = pair.slice(0, separatorIndex).trim();
    const raw = pair.slice(separatorIndex + 1).trim();
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || !validator(parsed)) {
      throw new Error(`Invalid value for ${flag}: ${pair}`);
    }
    result[key] = parsed;
  }
  return Object.keys(result).length > 0 ? result : undefined;
};

const parseJsonContent = (content: string, filePath: string, label: string): unknown => {
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  try {
    return JSON.parse(normalized) as unknown;
  } catch {
    throw new Error(`${label} json parse failed: ${filePath}`);
  }
};

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};
  let json = false;

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current) {
      continue;
    }
    if (current === '--json') {
      json = true;
      continue;
    }
    if (current === '--') {
      continue;
    }
    if (!current.startsWith('--')) {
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

  const thresholds: Partial<SmokeGateThresholds> = {};
  const minTotalPaths = parseNumber(argsMap['--min-total-paths'], '--min-total-paths');
  const minAdjustedSuccessRate = parseNumber(argsMap['--min-adjusted-success-rate'], '--min-adjusted-success-rate');
  const minDomDetectionCoverage = parseNumber(argsMap['--min-dom-detection-coverage'], '--min-dom-detection-coverage');
  const minComplexDomSuccessRate = parseNumber(argsMap['--min-complex-dom-success-rate'], '--min-complex-dom-success-rate');
  const maxComplexDomRegressionFlags = parseNumber(
    argsMap['--max-complex-dom-regression-flags'],
    '--max-complex-dom-regression-flags'
  );
  const maxComplexDomRegressionReasonHits = parseKeyValueNumberMap(
    argsMap['--max-complex-dom-regression-reason-hits'],
    '--max-complex-dom-regression-reason-hits',
    (num) => num >= 0
  );
  const maxUnblockedFailureRate = parseNumber(argsMap['--max-unblocked-failure-rate'], '--max-unblocked-failure-rate');
  const maxBlockedRate = parseNumber(argsMap['--max-blocked-rate'], '--max-blocked-rate');
  const maxAverageSiteDurationMs = parseNumber(argsMap['--max-average-site-duration-ms'], '--max-average-site-duration-ms');
  const maxAdjustedRegression = parseNumber(argsMap['--max-adjusted-regression'], '--max-adjusted-regression');
  const maxHotBucketCount = parseNumber(argsMap['--max-hot-bucket-count'], '--max-hot-bucket-count');
  const maxBotSuspectedRate = parseNumber(argsMap['--max-bot-suspected-rate'], '--max-bot-suspected-rate');
  const maxBotSignalCount = parseNumber(argsMap['--max-bot-signal-count'], '--max-bot-signal-count');
  const maxFailureLayerRate = parseKeyValueNumberMap(
    argsMap['--max-failure-layer-rate'],
    '--max-failure-layer-rate',
    (num) => num >= 0 && num <= 1
  );
  const maxRecoveryStrategyHits = parseKeyValueNumberMap(
    argsMap['--max-recovery-strategy-hits'],
    '--max-recovery-strategy-hits',
    (num) => num >= 0
  );
  const warnOnlyChecks = parseList(argsMap['--warn-only-checks']);

  if (minTotalPaths !== undefined) thresholds.minTotalPaths = minTotalPaths;
  if (minAdjustedSuccessRate !== undefined) thresholds.minAdjustedSuccessRate = minAdjustedSuccessRate;
  if (minDomDetectionCoverage !== undefined) thresholds.minDomDetectionCoverage = minDomDetectionCoverage;
  if (minComplexDomSuccessRate !== undefined) thresholds.minComplexDomSuccessRate = minComplexDomSuccessRate;
  if (maxComplexDomRegressionFlags !== undefined) thresholds.maxComplexDomRegressionFlags = maxComplexDomRegressionFlags;
  if (maxComplexDomRegressionReasonHits) {
    thresholds.maxComplexDomRegressionReasonHits = maxComplexDomRegressionReasonHits;
  }
  if (maxUnblockedFailureRate !== undefined) thresholds.maxUnblockedFailureRate = maxUnblockedFailureRate;
  if (maxBlockedRate !== undefined) thresholds.maxBlockedRate = maxBlockedRate;
  if (maxAverageSiteDurationMs !== undefined) thresholds.maxAverageSiteDurationMs = maxAverageSiteDurationMs;
  if (maxAdjustedRegression !== undefined) thresholds.maxAdjustedRegression = maxAdjustedRegression;
  if (maxHotBucketCount !== undefined) thresholds.maxHotBucketCount = maxHotBucketCount;
  if (maxBotSuspectedRate !== undefined) thresholds.maxBotSuspectedRate = maxBotSuspectedRate;
  if (maxBotSignalCount !== undefined) thresholds.maxBotSignalCount = maxBotSignalCount;
  if (maxFailureLayerRate) thresholds.maxFailureLayerRate = maxFailureLayerRate;
  if (maxRecoveryStrategyHits) thresholds.maxRecoveryStrategyHits = maxRecoveryStrategyHits;
  if (warnOnlyChecks) thresholds.warnOnlyChecks = warnOnlyChecks;

  const parsed: CliArgs = {
    latest: argsMap['--latest']
      ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-latest.json'),
    json,
    thresholds
  };

  const compare = argsMap['--compare'];
  const trend = argsMap['--trend'];
  const thresholdConfig = argsMap['--threshold-config'];
  const thresholdProfile = argsMap['--threshold-profile'];
  const degradeMode = parseSmokeGateDegradeMode(argsMap['--degrade-mode']);
  const allowBuckets = parseList(argsMap['--allow-buckets']);
  if (compare) {
    parsed.compare = compare;
  }
  if (trend) {
    parsed.trend = trend;
  }
  if (thresholdConfig) {
    parsed.thresholdConfig = thresholdConfig;
  }
  if (thresholdProfile) {
    parsed.thresholdProfile = thresholdProfile;
  }
  if (degradeMode) {
    parsed.degradeMode = degradeMode;
  }
  if (thresholdProfile && !thresholdConfig) {
    throw new Error('--threshold-profile requires --threshold-config');
  }
  if (allowBuckets) {
    parsed.allowBuckets = allowBuckets;
  }
  return parsed;
};

const readJsonIfExists = async (filePath: string | undefined): Promise<unknown | undefined> => {
  if (!filePath) {
    return undefined;
  }
  const resolved = path.resolve(process.cwd(), filePath);
  try {
    const content = await fs.readFile(resolved, 'utf8');
    return parseJsonContent(content, filePath, 'input');
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
};

const readRequiredJson = async (filePath: string): Promise<unknown> => {
  const resolved = path.resolve(process.cwd(), filePath);
  try {
    const content = await fs.readFile(resolved, 'utf8');
    return parseJsonContent(content, filePath, 'threshold config');
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`threshold config file not found: ${filePath}`);
    }
    throw error;
  }
};

const resolveThresholdsFromConfig = async (args: CliArgs): Promise<Partial<SmokeGateThresholds>> => {
  if (!args.thresholdConfig) {
    return {};
  }
  const configRaw = await readRequiredJson(args.thresholdConfig);
  const config = parseSmokeGateThresholdConfig(configRaw);
  return resolveSmokeGateThresholdsByProfile(config, args.thresholdProfile);
};

const renderTextResult = (
  result: ReturnType<typeof evaluateSmokeGate>,
  usedThresholds: SmokeGateThresholds,
  args: CliArgs
) => {
  process.stdout.write(`Smoke Gate: ${result.severity}\n`);
  process.stdout.write(`- totalPaths: ${result.metrics.totalPaths}\n`);
  process.stdout.write(`- adjustedSuccessRate: ${result.metrics.adjustedSuccessRate}\n`);
  if (typeof result.metrics.domDetectionCoverage === 'number') {
    process.stdout.write(`- domDetectionCoverage: ${result.metrics.domDetectionCoverage}\n`);
  }
  if (typeof result.metrics.complexDomSuccessRate === 'number') {
    process.stdout.write(`- complexDomSuccessRate: ${result.metrics.complexDomSuccessRate}\n`);
  }
  if (typeof result.metrics.complexDomPathCount === 'number') {
    process.stdout.write(`- complexDomPathCount: ${result.metrics.complexDomPathCount}\n`);
  }
  if (typeof result.metrics.complexDomRegressionFlagCount === 'number') {
    process.stdout.write(`- complexDomRegressionFlagCount: ${result.metrics.complexDomRegressionFlagCount}\n`);
  }
  if (result.metrics.complexDomRegressionReasonHits && Object.keys(result.metrics.complexDomRegressionReasonHits).length > 0) {
    process.stdout.write(`- complexDomRegressionReasonHits: ${JSON.stringify(result.metrics.complexDomRegressionReasonHits)}\n`);
  }
  process.stdout.write(`- unblockedFailureRate: ${result.metrics.unblockedFailureRate}\n`);
  process.stdout.write(`- blockedRate: ${result.metrics.blockedRate}\n`);
  process.stdout.write(`- averageSiteDurationMs: ${result.metrics.averageSiteDurationMs}\n`);
  if (typeof result.metrics.adjustedRegression === 'number') {
    process.stdout.write(`- adjustedRegression: ${result.metrics.adjustedRegression}\n`);
  }
  if (typeof result.metrics.hotNonAllowedBucketCount === 'number') {
    process.stdout.write(`- hotNonAllowedBucketCount: ${result.metrics.hotNonAllowedBucketCount}\n`);
  }
  if (typeof result.metrics.botSuspectedRate === 'number') {
    process.stdout.write(`- botSuspectedRate: ${result.metrics.botSuspectedRate}\n`);
  }
  if (typeof result.metrics.botSignalCount === 'number') {
    process.stdout.write(`- botSignalCount: ${result.metrics.botSignalCount}\n`);
  }
  if (result.metrics.failureLayerRates && Object.keys(result.metrics.failureLayerRates).length > 0) {
    process.stdout.write(`- failureLayerRates: ${JSON.stringify(result.metrics.failureLayerRates)}\n`);
  }
  if (result.metrics.recoveryStrategyHits && Object.keys(result.metrics.recoveryStrategyHits).length > 0) {
    process.stdout.write(`- recoveryStrategyHits: ${JSON.stringify(result.metrics.recoveryStrategyHits)}\n`);
  }
  process.stdout.write('Checks:\n');
  for (const check of result.checks) {
    const warnMatched = !check.pass && result.warnedChecks.some((item) => item.key === check.key);
    const mark = check.pass ? 'OK ' : warnMatched ? 'WARN' : 'ERR';
    process.stdout.write(`  [${mark}] ${check.key} actual=${check.actual} expected=${check.expected}\n`);
  }
  process.stdout.write(`  failedChecks=${result.failedChecks.length}\n`);
  process.stdout.write(`  warnedChecks=${result.warnedChecks.length}\n`);
  process.stdout.write(`  hardFailedChecks=${result.hardFailedChecks.length}\n`);
  process.stdout.write('Thresholds:\n');
  process.stdout.write(`  minTotalPaths=${usedThresholds.minTotalPaths}\n`);
  process.stdout.write(`  minAdjustedSuccessRate=${usedThresholds.minAdjustedSuccessRate}\n`);
  if (typeof usedThresholds.minDomDetectionCoverage === 'number') {
    process.stdout.write(`  minDomDetectionCoverage=${usedThresholds.minDomDetectionCoverage}\n`);
  }
  if (typeof usedThresholds.minComplexDomSuccessRate === 'number') {
    process.stdout.write(`  minComplexDomSuccessRate=${usedThresholds.minComplexDomSuccessRate}\n`);
  }
  if (typeof usedThresholds.maxComplexDomRegressionFlags === 'number') {
    process.stdout.write(`  maxComplexDomRegressionFlags=${usedThresholds.maxComplexDomRegressionFlags}\n`);
  }
  if (
    usedThresholds.maxComplexDomRegressionReasonHits
    && Object.keys(usedThresholds.maxComplexDomRegressionReasonHits).length > 0
  ) {
    process.stdout.write(
      `  maxComplexDomRegressionReasonHits=${JSON.stringify(usedThresholds.maxComplexDomRegressionReasonHits)}\n`
    );
  }
  process.stdout.write(`  maxUnblockedFailureRate=${usedThresholds.maxUnblockedFailureRate}\n`);
  process.stdout.write(`  maxBlockedRate=${usedThresholds.maxBlockedRate}\n`);
  process.stdout.write(`  maxAverageSiteDurationMs=${usedThresholds.maxAverageSiteDurationMs}\n`);
  if (typeof usedThresholds.maxAdjustedRegression === 'number') {
    process.stdout.write(`  maxAdjustedRegression=${usedThresholds.maxAdjustedRegression}\n`);
  }
  if (typeof usedThresholds.maxHotBucketCount === 'number') {
    process.stdout.write(`  maxHotBucketCount=${usedThresholds.maxHotBucketCount}\n`);
  }
  if (typeof usedThresholds.maxBotSuspectedRate === 'number') {
    process.stdout.write(`  maxBotSuspectedRate=${usedThresholds.maxBotSuspectedRate}\n`);
  }
  if (typeof usedThresholds.maxBotSignalCount === 'number') {
    process.stdout.write(`  maxBotSignalCount=${usedThresholds.maxBotSignalCount}\n`);
  }
  if (usedThresholds.maxFailureLayerRate && Object.keys(usedThresholds.maxFailureLayerRate).length > 0) {
    process.stdout.write(`  maxFailureLayerRate=${JSON.stringify(usedThresholds.maxFailureLayerRate)}\n`);
  }
  if (usedThresholds.maxRecoveryStrategyHits && Object.keys(usedThresholds.maxRecoveryStrategyHits).length > 0) {
    process.stdout.write(`  maxRecoveryStrategyHits=${JSON.stringify(usedThresholds.maxRecoveryStrategyHits)}\n`);
  }
  if (usedThresholds.warnOnlyChecks && usedThresholds.warnOnlyChecks.length > 0) {
    process.stdout.write(`  warnOnlyChecks=${JSON.stringify(usedThresholds.warnOnlyChecks)}\n`);
  }
  if (args.thresholdConfig) {
    process.stdout.write(`  thresholdConfig=${args.thresholdConfig}\n`);
  }
  if (args.thresholdProfile) {
    process.stdout.write(`  thresholdProfile=${args.thresholdProfile}\n`);
  }
  if (args.degradeMode) {
    process.stdout.write(`  degradeMode=${args.degradeMode}\n`);
  }
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const configThresholds = await resolveThresholdsFromConfig(args);
  const mergedThresholds = mergeSmokeGateThresholds(configThresholds, args.thresholds);
  const usedThresholds = mergeSmokeGateThresholds(DEFAULT_SMOKE_GATE_THRESHOLDS, mergedThresholds) as SmokeGateThresholds;
  const effectiveThresholds = applySmokeGateDegradeMode(usedThresholds, args.degradeMode);
  const latestRaw = await readJsonIfExists(args.latest);
  if (!latestRaw || typeof latestRaw !== 'object') {
    throw new Error(`latest file not found or invalid: ${args.latest}`);
  }

  const input: EvaluateSmokeGateInput = {
    latest: latestRaw as Record<string, unknown>,
    thresholds: effectiveThresholds
  };
  const compareRaw = await readJsonIfExists(args.compare);
  if (compareRaw && typeof compareRaw === 'object') {
    input.compare = compareRaw as Record<string, unknown>;
  }
  const trendRaw = await readJsonIfExists(args.trend);
  if (trendRaw && typeof trendRaw === 'object') {
    input.trend = trendRaw as Record<string, unknown>;
  }
  if (args.allowBuckets) {
    input.allowBuckets = args.allowBuckets;
  }

  const result = evaluateSmokeGate(input);
  if (args.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    renderTextResult(result, effectiveThresholds, args);
  }

  if (!result.pass) {
    process.exitCode = 1;
  }
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
