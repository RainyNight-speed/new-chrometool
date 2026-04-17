export interface SmokeGateThresholds {
  minTotalPaths: number;
  minAdjustedSuccessRate: number;
  minDomDetectionCoverage?: number;
  minComplexDomSuccessRate?: number;
  maxComplexDomRegressionFlags?: number;
  maxComplexDomRegressionReasonHits?: Record<string, number>;
  maxUnblockedFailureRate: number;
  maxBlockedRate: number;
  maxAverageSiteDurationMs: number;
  maxAdjustedRegression?: number;
  maxHotBucketCount?: number;
  maxFailureLayerRate?: Record<string, number>;
  maxRecoveryStrategyHits?: Record<string, number>;
  maxBotSuspectedRate?: number;
  maxBotSignalCount?: number;
  warnOnlyChecks?: string[];
}

export interface SmokeGateCheck {
  key: string;
  pass: boolean;
  actual: number;
  expected: string;
  message: string;
}

export interface SmokeGateEvaluation {
  pass: boolean;
  severity: 'PASS' | 'WARN' | 'FAIL';
  checks: SmokeGateCheck[];
  failedChecks: SmokeGateCheck[];
  warnedChecks: SmokeGateCheck[];
  hardFailedChecks: SmokeGateCheck[];
  metrics: {
    totalPaths: number;
    adjustedSuccessRate: number;
    domDetectionCoverage?: number;
    complexDomSuccessRate?: number;
    complexDomPathCount?: number;
    complexDomRegressionFlagCount?: number;
    complexDomRegressionReasonHits?: Record<string, number>;
    unblockedFailureRate: number;
    blockedRate: number;
    averageSiteDurationMs: number;
    adjustedRegression?: number;
    unblockedFailedPathCount: number;
    blockedPathCount: number;
    hotNonAllowedBucketCount?: number;
    failureLayerRates?: Record<string, number>;
    recoveryStrategyHits?: Record<string, number>;
    botSuspectedRate?: number;
    botSignalCount?: number;
  };
}

interface FailedPathLike {
  errorBucket?: unknown;
  flaky?: unknown;
}

interface SmokeLatestLike {
  totalPaths?: unknown;
  adjustedSuccessRate?: unknown;
  blockedTotalPaths?: unknown;
  averageSiteDurationMs?: unknown;
  failedPaths?: unknown;
  failureLayers?: unknown;
  recoveryStrategyBuckets?: unknown;
  botSignalStats?: unknown;
  complexDomStats?: unknown;
}

interface SmokeCompareLike {
  delta?: { adjustedSuccessRate?: unknown };
}

interface SmokeTrendLike {
  insights?: {
    hotBuckets?: Array<{ bucket?: unknown }>;
    complexDom?: {
      regression?: {
        flagged?: unknown;
        reasons?: unknown;
      };
    };
  };
}

interface BotSignalStatsLike {
  suspectedPaths?: unknown;
  totalSignals?: unknown;
}

interface ComplexDomBucketLike {
  totalPaths?: unknown;
  successRate?: unknown;
}

interface ComplexDomStatsLike {
  detectionCoverage?: unknown;
  complex?: ComplexDomBucketLike;
}

export interface EvaluateSmokeGateInput {
  latest: SmokeLatestLike;
  compare?: SmokeCompareLike;
  trend?: SmokeTrendLike;
  thresholds?: Partial<SmokeGateThresholds>;
  allowBuckets?: string[];
}

export const DEFAULT_SMOKE_GATE_THRESHOLDS: SmokeGateThresholds = {
  minTotalPaths: 6,
  minAdjustedSuccessRate: 0.6,
  maxUnblockedFailureRate: 0.2,
  maxBlockedRate: 0.5,
  maxAverageSiteDurationMs: 30000
};

const asNumber = (value: unknown, fallback: number): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return fallback;
};

const asString = (value: unknown): string | undefined => {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return undefined;
};

const asFailedPaths = (value: unknown): FailedPathLike[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item) => item && typeof item === 'object') as FailedPathLike[];
};

const asNumberMap = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, mapValue] of Object.entries(value as Record<string, unknown>)) {
    if (typeof mapValue === 'number' && Number.isFinite(mapValue) && mapValue >= 0) {
      result[key] = mapValue;
    }
  }
  return result;
};

const asStringList = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => asString(item))
    .filter((item): item is string => typeof item === 'string' && item.length > 0);
};

const normalizeCheckKeySet = (value: string[] | undefined): Set<string> => {
  if (!value || value.length === 0) {
    return new Set<string>();
  }
  return new Set(value.map((item) => item.trim()).filter((item) => item.length > 0));
};

const formatLowerBound = (value: number): string => `>= ${value}`;
const formatUpperBound = (value: number): string => `<= ${value}`;

export const evaluateSmokeGate = (input: EvaluateSmokeGateInput): SmokeGateEvaluation => {
  const thresholds: SmokeGateThresholds = { ...DEFAULT_SMOKE_GATE_THRESHOLDS, ...(input.thresholds ?? {}) };
  const allowBuckets = new Set((input.allowBuckets ?? ['BOT_CHALLENGE']).map((item) => item.trim()).filter(Boolean));
  const warnOnlyCheckKeys = normalizeCheckKeySet(thresholds.warnOnlyChecks);
  const latest = input.latest;

  const totalPaths = asNumber(latest.totalPaths, 0);
  const adjustedSuccessRate = asNumber(latest.adjustedSuccessRate, 0);
  const averageSiteDurationMs = asNumber(latest.averageSiteDurationMs, Number.POSITIVE_INFINITY);
  const blockedPathCount = asNumber(latest.blockedTotalPaths, 0);
  const blockedRate = totalPaths > 0 ? blockedPathCount / totalPaths : 1;
  const failureLayerCounts = asNumberMap(latest.failureLayers);
  const recoveryStrategyHits = asNumberMap(latest.recoveryStrategyBuckets);
  const botSignalStats = latest.botSignalStats as BotSignalStatsLike | undefined;
  const botSuspectedPaths = asNumber(botSignalStats?.suspectedPaths, 0);
  const botSignalCount = asNumber(botSignalStats?.totalSignals, 0);
  const botSuspectedRate = totalPaths > 0 ? botSuspectedPaths / totalPaths : 0;
  const complexDomStats = latest.complexDomStats as ComplexDomStatsLike | undefined;
  const domDetectionCoverage = asNumber(complexDomStats?.detectionCoverage, Number.NaN);
  const complexDomPathCount = asNumber(complexDomStats?.complex?.totalPaths, 0);
  const complexDomSuccessRate = asNumber(
    complexDomStats?.complex?.successRate,
    complexDomPathCount > 0 ? Number.NaN : 1
  );
  const hasComplexDomSample = complexDomPathCount > 0;
  const complexDomRegressionFlagCount = input.trend?.insights?.complexDom?.regression?.flagged === true ? 1 : 0;
  const complexDomRegressionReasons = asStringList(input.trend?.insights?.complexDom?.regression?.reasons);
  const complexDomRegressionReasonHits = complexDomRegressionReasons.reduce<Record<string, number>>((acc, reason) => {
    acc[reason] = (acc[reason] ?? 0) + 1;
    return acc;
  }, {});

  const failedPaths = asFailedPaths(latest.failedPaths);
  const unblockedFailedPathCount = failedPaths.filter((item) => {
    const flaky = item.flaky === true;
    const bucket = asString(item.errorBucket);
    return !flaky && !bucket ? true : !flaky && !allowBuckets.has(bucket ?? '');
  }).length;
  const unblockedFailureRate = totalPaths > 0 ? unblockedFailedPathCount / totalPaths : 1;

  const checks: SmokeGateCheck[] = [];
  checks.push({
    key: 'minTotalPaths',
    pass: totalPaths >= thresholds.minTotalPaths,
    actual: totalPaths,
    expected: formatLowerBound(thresholds.minTotalPaths),
    message: 'coverage paths should reach minimum sample size'
  });
  checks.push({
    key: 'minAdjustedSuccessRate',
    pass: adjustedSuccessRate >= thresholds.minAdjustedSuccessRate,
    actual: Number(adjustedSuccessRate.toFixed(4)),
    expected: formatLowerBound(thresholds.minAdjustedSuccessRate),
    message: 'adjusted success rate should stay above threshold'
  });
  if (typeof thresholds.minDomDetectionCoverage === 'number') {
    const hasCoverageMetric = Number.isFinite(domDetectionCoverage);
    checks.push({
      key: 'minDomDetectionCoverage',
      pass: hasCoverageMetric && domDetectionCoverage >= thresholds.minDomDetectionCoverage,
      actual: hasCoverageMetric ? Number(domDetectionCoverage.toFixed(4)) : Number.NaN,
      expected: formatLowerBound(thresholds.minDomDetectionCoverage),
      message: 'DOM complexity detection coverage should stay above threshold'
    });
  }
  if (typeof thresholds.minComplexDomSuccessRate === 'number') {
    const hasComplexMetric = Number.isFinite(complexDomSuccessRate) && hasComplexDomSample;
    checks.push({
      key: 'minComplexDomSuccessRate',
      pass: hasComplexMetric && complexDomSuccessRate >= thresholds.minComplexDomSuccessRate,
      actual: hasComplexMetric ? Number(complexDomSuccessRate.toFixed(4)) : Number.NaN,
      expected: formatLowerBound(thresholds.minComplexDomSuccessRate),
      message: 'complex-DOM path success rate should stay above threshold'
    });
  }
  if (typeof thresholds.maxComplexDomRegressionFlags === 'number') {
    checks.push({
      key: 'maxComplexDomRegressionFlags',
      pass: complexDomRegressionFlagCount <= thresholds.maxComplexDomRegressionFlags,
      actual: complexDomRegressionFlagCount,
      expected: formatUpperBound(thresholds.maxComplexDomRegressionFlags),
      message: 'complex-DOM trend regression flags should stay under threshold'
    });
  }
  const complexDomReasonThresholds = thresholds.maxComplexDomRegressionReasonHits ?? {};
  for (const [reason, maxHits] of Object.entries(complexDomReasonThresholds)) {
    const actualHits = complexDomRegressionReasonHits[reason] ?? 0;
    checks.push({
      key: `maxComplexDomRegressionReasonHits:${reason}`,
      pass: actualHits <= maxHits,
      actual: actualHits,
      expected: formatUpperBound(maxHits),
      message: `complex-DOM regression reason ${reason} should stay under threshold`
    });
  }
  checks.push({
    key: 'maxUnblockedFailureRate',
    pass: unblockedFailureRate <= thresholds.maxUnblockedFailureRate,
    actual: Number(unblockedFailureRate.toFixed(4)),
    expected: formatUpperBound(thresholds.maxUnblockedFailureRate),
    message: 'non-allowed failures should stay under threshold'
  });
  checks.push({
    key: 'maxBlockedRate',
    pass: blockedRate <= thresholds.maxBlockedRate,
    actual: Number(blockedRate.toFixed(4)),
    expected: formatUpperBound(thresholds.maxBlockedRate),
    message: 'blocked-path ratio should stay under threshold'
  });
  checks.push({
    key: 'maxAverageSiteDurationMs',
    pass: averageSiteDurationMs <= thresholds.maxAverageSiteDurationMs,
    actual: Math.round(averageSiteDurationMs),
    expected: formatUpperBound(thresholds.maxAverageSiteDurationMs),
    message: 'average site duration should stay under threshold'
  });

  const adjustedRegression = asNumber(input.compare?.delta?.adjustedSuccessRate, Number.NaN);
  if (typeof thresholds.maxAdjustedRegression === 'number') {
    const hasRegressionMetric = Number.isFinite(adjustedRegression);
    checks.push({
      key: 'maxAdjustedRegression',
      pass: hasRegressionMetric && adjustedRegression >= -thresholds.maxAdjustedRegression,
      actual: hasRegressionMetric ? Number(adjustedRegression.toFixed(4)) : Number.NaN,
      expected: formatLowerBound(-thresholds.maxAdjustedRegression),
      message: 'adjusted success regression should stay in accepted range'
    });
  }

  const hotBuckets = Array.isArray(input.trend?.insights?.hotBuckets) ? input.trend?.insights?.hotBuckets ?? [] : [];
  const hotNonAllowedBucketCount = hotBuckets.filter((item) => {
    const bucket = asString(item.bucket);
    return bucket && !allowBuckets.has(bucket);
  }).length;
  if (typeof thresholds.maxHotBucketCount === 'number') {
    checks.push({
      key: 'maxHotBucketCount',
      pass: hotNonAllowedBucketCount <= thresholds.maxHotBucketCount,
      actual: hotNonAllowedBucketCount,
      expected: formatUpperBound(thresholds.maxHotBucketCount),
      message: 'non-allowed hot buckets should stay under threshold'
    });
  }

  const failureLayerThresholds = thresholds.maxFailureLayerRate ?? {};
  const failureLayerRates: Record<string, number> = {};
  for (const [layer, maxRate] of Object.entries(failureLayerThresholds)) {
    const count = failureLayerCounts[layer] ?? 0;
    const actualRate = totalPaths > 0 ? count / totalPaths : 1;
    const roundedRate = Number(actualRate.toFixed(4));
    failureLayerRates[layer] = roundedRate;
    checks.push({
      key: `maxFailureLayerRate:${layer}`,
      pass: roundedRate <= maxRate,
      actual: roundedRate,
      expected: formatUpperBound(maxRate),
      message: `failure layer ${layer} rate should stay under threshold`
    });
  }

  const recoveryStrategyThresholds = thresholds.maxRecoveryStrategyHits ?? {};
  for (const [strategyId, maxHits] of Object.entries(recoveryStrategyThresholds)) {
    const actualHits = recoveryStrategyHits[strategyId] ?? 0;
    checks.push({
      key: `maxRecoveryStrategyHits:${strategyId}`,
      pass: actualHits <= maxHits,
      actual: actualHits,
      expected: formatUpperBound(maxHits),
      message: `recovery strategy ${strategyId} hit count should stay under threshold`
    });
  }

  if (typeof thresholds.maxBotSuspectedRate === 'number') {
    checks.push({
      key: 'maxBotSuspectedRate',
      pass: botSuspectedRate <= thresholds.maxBotSuspectedRate,
      actual: Number(botSuspectedRate.toFixed(4)),
      expected: formatUpperBound(thresholds.maxBotSuspectedRate),
      message: 'bot-suspected path ratio should stay under threshold'
    });
  }
  if (typeof thresholds.maxBotSignalCount === 'number') {
    checks.push({
      key: 'maxBotSignalCount',
      pass: botSignalCount <= thresholds.maxBotSignalCount,
      actual: botSignalCount,
      expected: formatUpperBound(thresholds.maxBotSignalCount),
      message: 'bot signal count should stay under threshold'
    });
  }

  const failedChecks = checks.filter((item) => !item.pass);
  const warnedChecks = failedChecks.filter((item) => warnOnlyCheckKeys.has(item.key));
  const hardFailedChecks = failedChecks.filter((item) => !warnOnlyCheckKeys.has(item.key));
  const severity: SmokeGateEvaluation['severity'] = hardFailedChecks.length > 0
    ? 'FAIL'
    : warnedChecks.length > 0
      ? 'WARN'
      : 'PASS';
  const pass = severity !== 'FAIL';
  const metrics: SmokeGateEvaluation['metrics'] = {
    totalPaths,
    adjustedSuccessRate: Number(adjustedSuccessRate.toFixed(4)),
    unblockedFailureRate: Number(unblockedFailureRate.toFixed(4)),
    blockedRate: Number(blockedRate.toFixed(4)),
    averageSiteDurationMs: Math.round(averageSiteDurationMs),
    unblockedFailedPathCount,
    blockedPathCount
  };

  if (Number.isFinite(domDetectionCoverage)) {
    metrics.domDetectionCoverage = Number(domDetectionCoverage.toFixed(4));
  }
  if (hasComplexDomSample && Number.isFinite(complexDomSuccessRate)) {
    metrics.complexDomSuccessRate = Number(complexDomSuccessRate.toFixed(4));
  }
  if (complexDomPathCount > 0) {
    metrics.complexDomPathCount = complexDomPathCount;
  }
  if (typeof thresholds.maxComplexDomRegressionFlags === 'number') {
    metrics.complexDomRegressionFlagCount = complexDomRegressionFlagCount;
  }
  if (Object.keys(complexDomReasonThresholds).length > 0) {
    metrics.complexDomRegressionReasonHits = complexDomRegressionReasonHits;
  }
  if (Number.isFinite(adjustedRegression)) {
    metrics.adjustedRegression = Number(adjustedRegression.toFixed(4));
  }
  if (typeof thresholds.maxHotBucketCount === 'number') {
    metrics.hotNonAllowedBucketCount = hotNonAllowedBucketCount;
  }
  if (Object.keys(failureLayerRates).length > 0) {
    metrics.failureLayerRates = failureLayerRates;
  }
  if (Object.keys(recoveryStrategyHits).length > 0) {
    metrics.recoveryStrategyHits = recoveryStrategyHits;
  }
  if (typeof thresholds.maxBotSuspectedRate === 'number') {
    metrics.botSuspectedRate = Number(botSuspectedRate.toFixed(4));
  }
  if (typeof thresholds.maxBotSignalCount === 'number') {
    metrics.botSignalCount = botSignalCount;
  }

  return {
    pass,
    severity,
    checks,
    failedChecks,
    warnedChecks,
    hardFailedChecks,
    metrics
  };
};
