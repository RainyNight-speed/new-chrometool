import type { SmokeGateThresholds } from './smoke-gate';

export type SmokeGateDegradeMode = 'strict' | 'warn' | 'observe';

const BASE_GATE_CHECK_KEYS = [
  'minTotalPaths',
  'minAdjustedSuccessRate',
  'maxUnblockedFailureRate',
  'maxBlockedRate',
  'maxAverageSiteDurationMs'
] as const;

const ANTI_BOT_WARN_ONLY_CHECK_KEYS = [
  'maxBlockedRate',
  'maxBotSuspectedRate',
  'maxBotSignalCount',
  'maxFailureLayerRate:wait'
] as const;

const withUniqueItems = (base: string[] | undefined, extra: readonly string[]): string[] => {
  const set = new Set<string>((base ?? []).map((item) => item.trim()).filter((item) => item.length > 0));
  for (const item of extra) {
    set.add(item);
  }
  return Array.from(set);
};

export const collectSmokeGateCheckKeys = (thresholds: SmokeGateThresholds): string[] => {
  const keys: string[] = [...BASE_GATE_CHECK_KEYS];

  if (typeof thresholds.minDomDetectionCoverage === 'number') keys.push('minDomDetectionCoverage');
  if (typeof thresholds.minComplexDomSuccessRate === 'number') keys.push('minComplexDomSuccessRate');
  if (typeof thresholds.maxComplexDomRegressionFlags === 'number') keys.push('maxComplexDomRegressionFlags');
  if (typeof thresholds.maxAdjustedRegression === 'number') keys.push('maxAdjustedRegression');
  if (typeof thresholds.maxHotBucketCount === 'number') keys.push('maxHotBucketCount');
  if (typeof thresholds.maxBotSuspectedRate === 'number') keys.push('maxBotSuspectedRate');
  if (typeof thresholds.maxBotSignalCount === 'number') keys.push('maxBotSignalCount');

  if (thresholds.maxFailureLayerRate) {
    for (const layer of Object.keys(thresholds.maxFailureLayerRate)) {
      keys.push(`maxFailureLayerRate:${layer}`);
    }
  }
  if (thresholds.maxRecoveryStrategyHits) {
    for (const strategyId of Object.keys(thresholds.maxRecoveryStrategyHits)) {
      keys.push(`maxRecoveryStrategyHits:${strategyId}`);
    }
  }
  if (thresholds.maxComplexDomRegressionReasonHits) {
    for (const reason of Object.keys(thresholds.maxComplexDomRegressionReasonHits)) {
      keys.push(`maxComplexDomRegressionReasonHits:${reason}`);
    }
  }

  return withUniqueItems(undefined, keys);
};

export const applySmokeGateDegradeMode = (
  thresholds: SmokeGateThresholds,
  mode: SmokeGateDegradeMode = 'strict'
): SmokeGateThresholds => {
  if (mode === 'strict') {
    if (thresholds.warnOnlyChecks) {
      return {
        ...thresholds,
        warnOnlyChecks: [...thresholds.warnOnlyChecks]
      };
    }
    const { warnOnlyChecks: _warnOnlyChecks, ...rest } = thresholds;
    return rest;
  }

  if (mode === 'warn') {
    return {
      ...thresholds,
      warnOnlyChecks: withUniqueItems(thresholds.warnOnlyChecks, ANTI_BOT_WARN_ONLY_CHECK_KEYS)
    };
  }

  return {
    ...thresholds,
    warnOnlyChecks: collectSmokeGateCheckKeys(thresholds)
  };
};

export const parseSmokeGateDegradeMode = (value: string | undefined): SmokeGateDegradeMode | undefined => {
  if (!value) {
    return undefined;
  }
  if (value === 'strict' || value === 'warn' || value === 'observe') {
    return value;
  }
  throw new Error(`Invalid degrade mode: ${value}. Expected strict|warn|observe`);
};
