import type { SmokeGateThresholds } from './smoke-gate';

export interface SmokeGateThresholdConfig {
  base?: Partial<SmokeGateThresholds>;
  profiles?: Record<string, Partial<SmokeGateThresholds>>;
}

const ROOT_KEYS = new Set(['base', 'profiles']);
const THRESHOLD_KEYS = new Set([
  'minTotalPaths',
  'minAdjustedSuccessRate',
  'minDomDetectionCoverage',
  'minComplexDomSuccessRate',
  'maxComplexDomRegressionFlags',
  'maxComplexDomRegressionReasonHits',
  'maxUnblockedFailureRate',
  'maxBlockedRate',
  'maxAverageSiteDurationMs',
  'maxAdjustedRegression',
  'maxHotBucketCount',
  'maxFailureLayerRate',
  'maxRecoveryStrategyHits',
  'maxBotSuspectedRate',
  'maxBotSignalCount',
  'warnOnlyChecks'
]);

const isFiniteNumber = (value: unknown): value is number => {
  return typeof value === 'number' && Number.isFinite(value);
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return !!value && typeof value === 'object' && !Array.isArray(value);
};

const pushUnknownKeyErrors = (
  value: Record<string, unknown>,
  allowed: Set<string>,
  path: string,
  errors: string[]
) => {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      errors.push(`${path}.${key} is not allowed`);
    }
  }
};

const sanitizeNumberMap = (value: unknown, validator: (num: number) => boolean): Record<string, number> | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const sanitized: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isFiniteNumber(raw) || !validator(raw)) {
      continue;
    }
    sanitized[key] = raw;
  }
  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
};

const sanitizeStringList = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const sanitized = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
  return sanitized.length > 0 ? sanitized : undefined;
};

const sanitizeThresholds = (value: unknown): Partial<SmokeGateThresholds> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const raw = value as Record<string, unknown>;
  const thresholds: Partial<SmokeGateThresholds> = {};

  if (isFiniteNumber(raw.minTotalPaths) && raw.minTotalPaths > 0) thresholds.minTotalPaths = raw.minTotalPaths;
  if (isFiniteNumber(raw.minAdjustedSuccessRate) && raw.minAdjustedSuccessRate >= 0 && raw.minAdjustedSuccessRate <= 1) {
    thresholds.minAdjustedSuccessRate = raw.minAdjustedSuccessRate;
  }
  if (isFiniteNumber(raw.minDomDetectionCoverage) && raw.minDomDetectionCoverage >= 0 && raw.minDomDetectionCoverage <= 1) {
    thresholds.minDomDetectionCoverage = raw.minDomDetectionCoverage;
  }
  if (isFiniteNumber(raw.minComplexDomSuccessRate) && raw.minComplexDomSuccessRate >= 0 && raw.minComplexDomSuccessRate <= 1) {
    thresholds.minComplexDomSuccessRate = raw.minComplexDomSuccessRate;
  }
  if (isFiniteNumber(raw.maxComplexDomRegressionFlags) && raw.maxComplexDomRegressionFlags >= 0) {
    thresholds.maxComplexDomRegressionFlags = raw.maxComplexDomRegressionFlags;
  }
  if (isFiniteNumber(raw.maxUnblockedFailureRate) && raw.maxUnblockedFailureRate >= 0 && raw.maxUnblockedFailureRate <= 1) {
    thresholds.maxUnblockedFailureRate = raw.maxUnblockedFailureRate;
  }
  if (isFiniteNumber(raw.maxBlockedRate) && raw.maxBlockedRate >= 0 && raw.maxBlockedRate <= 1) {
    thresholds.maxBlockedRate = raw.maxBlockedRate;
  }
  if (isFiniteNumber(raw.maxAverageSiteDurationMs) && raw.maxAverageSiteDurationMs > 0) {
    thresholds.maxAverageSiteDurationMs = raw.maxAverageSiteDurationMs;
  }
  if (isFiniteNumber(raw.maxAdjustedRegression) && raw.maxAdjustedRegression >= 0 && raw.maxAdjustedRegression <= 1) {
    thresholds.maxAdjustedRegression = raw.maxAdjustedRegression;
  }
  if (isFiniteNumber(raw.maxHotBucketCount) && raw.maxHotBucketCount >= 0) {
    thresholds.maxHotBucketCount = raw.maxHotBucketCount;
  }
  if (isFiniteNumber(raw.maxBotSuspectedRate) && raw.maxBotSuspectedRate >= 0 && raw.maxBotSuspectedRate <= 1) {
    thresholds.maxBotSuspectedRate = raw.maxBotSuspectedRate;
  }
  if (isFiniteNumber(raw.maxBotSignalCount) && raw.maxBotSignalCount >= 0) {
    thresholds.maxBotSignalCount = raw.maxBotSignalCount;
  }
  const warnOnlyChecks = sanitizeStringList(raw.warnOnlyChecks);
  if (warnOnlyChecks) {
    thresholds.warnOnlyChecks = warnOnlyChecks;
  }

  const maxFailureLayerRate = sanitizeNumberMap(raw.maxFailureLayerRate, (num) => num >= 0 && num <= 1);
  if (maxFailureLayerRate) {
    thresholds.maxFailureLayerRate = maxFailureLayerRate;
  }
  const maxRecoveryStrategyHits = sanitizeNumberMap(raw.maxRecoveryStrategyHits, (num) => num >= 0);
  if (maxRecoveryStrategyHits) {
    thresholds.maxRecoveryStrategyHits = maxRecoveryStrategyHits;
  }
  const maxComplexDomRegressionReasonHits = sanitizeNumberMap(raw.maxComplexDomRegressionReasonHits, (num) => num >= 0);
  if (maxComplexDomRegressionReasonHits) {
    thresholds.maxComplexDomRegressionReasonHits = maxComplexDomRegressionReasonHits;
  }

  return thresholds;
};

const validateNumberMap = (
  value: unknown,
  path: string,
  errors: string[],
  validator: (num: number) => boolean,
  message: string
) => {
  if (!isRecord(value)) {
    errors.push(`${path} should be an object`);
    return;
  }
  for (const [key, raw] of Object.entries(value)) {
    if (!isFiniteNumber(raw) || !validator(raw)) {
      errors.push(`${path}.${key} ${message}`);
    }
  }
};

const validateThresholds = (value: unknown, path: string, errors: string[]) => {
  if (!isRecord(value)) {
    errors.push(`${path} should be an object`);
    return;
  }
  pushUnknownKeyErrors(value, THRESHOLD_KEYS, path, errors);

  const minTotalPaths = value.minTotalPaths;
  if (minTotalPaths !== undefined && (!isFiniteNumber(minTotalPaths) || minTotalPaths <= 0)) {
    errors.push(`${path}.minTotalPaths should be a finite number > 0`);
  }

  const minAdjustedSuccessRate = value.minAdjustedSuccessRate;
  if (
    minAdjustedSuccessRate !== undefined
    && (!isFiniteNumber(minAdjustedSuccessRate) || minAdjustedSuccessRate < 0 || minAdjustedSuccessRate > 1)
  ) {
    errors.push(`${path}.minAdjustedSuccessRate should be in [0, 1]`);
  }

  const minDomDetectionCoverage = value.minDomDetectionCoverage;
  if (
    minDomDetectionCoverage !== undefined
    && (!isFiniteNumber(minDomDetectionCoverage) || minDomDetectionCoverage < 0 || minDomDetectionCoverage > 1)
  ) {
    errors.push(`${path}.minDomDetectionCoverage should be in [0, 1]`);
  }

  const minComplexDomSuccessRate = value.minComplexDomSuccessRate;
  if (
    minComplexDomSuccessRate !== undefined
    && (!isFiniteNumber(minComplexDomSuccessRate) || minComplexDomSuccessRate < 0 || minComplexDomSuccessRate > 1)
  ) {
    errors.push(`${path}.minComplexDomSuccessRate should be in [0, 1]`);
  }

  const maxComplexDomRegressionFlags = value.maxComplexDomRegressionFlags;
  if (
    maxComplexDomRegressionFlags !== undefined
    && (!isFiniteNumber(maxComplexDomRegressionFlags) || maxComplexDomRegressionFlags < 0)
  ) {
    errors.push(`${path}.maxComplexDomRegressionFlags should be a finite number >= 0`);
  }

  const maxUnblockedFailureRate = value.maxUnblockedFailureRate;
  if (
    maxUnblockedFailureRate !== undefined
    && (!isFiniteNumber(maxUnblockedFailureRate) || maxUnblockedFailureRate < 0 || maxUnblockedFailureRate > 1)
  ) {
    errors.push(`${path}.maxUnblockedFailureRate should be in [0, 1]`);
  }

  const maxBlockedRate = value.maxBlockedRate;
  if (maxBlockedRate !== undefined && (!isFiniteNumber(maxBlockedRate) || maxBlockedRate < 0 || maxBlockedRate > 1)) {
    errors.push(`${path}.maxBlockedRate should be in [0, 1]`);
  }

  const maxAverageSiteDurationMs = value.maxAverageSiteDurationMs;
  if (maxAverageSiteDurationMs !== undefined && (!isFiniteNumber(maxAverageSiteDurationMs) || maxAverageSiteDurationMs <= 0)) {
    errors.push(`${path}.maxAverageSiteDurationMs should be a finite number > 0`);
  }

  const maxAdjustedRegression = value.maxAdjustedRegression;
  if (
    maxAdjustedRegression !== undefined
    && (!isFiniteNumber(maxAdjustedRegression) || maxAdjustedRegression < 0 || maxAdjustedRegression > 1)
  ) {
    errors.push(`${path}.maxAdjustedRegression should be in [0, 1]`);
  }

  const maxHotBucketCount = value.maxHotBucketCount;
  if (maxHotBucketCount !== undefined && (!isFiniteNumber(maxHotBucketCount) || maxHotBucketCount < 0)) {
    errors.push(`${path}.maxHotBucketCount should be a finite number >= 0`);
  }

  const maxBotSuspectedRate = value.maxBotSuspectedRate;
  if (
    maxBotSuspectedRate !== undefined
    && (!isFiniteNumber(maxBotSuspectedRate) || maxBotSuspectedRate < 0 || maxBotSuspectedRate > 1)
  ) {
    errors.push(`${path}.maxBotSuspectedRate should be in [0, 1]`);
  }

  const maxBotSignalCount = value.maxBotSignalCount;
  if (maxBotSignalCount !== undefined && (!isFiniteNumber(maxBotSignalCount) || maxBotSignalCount < 0)) {
    errors.push(`${path}.maxBotSignalCount should be a finite number >= 0`);
  }
  const warnOnlyChecks = value.warnOnlyChecks;
  if (warnOnlyChecks !== undefined) {
    if (!Array.isArray(warnOnlyChecks)) {
      errors.push(`${path}.warnOnlyChecks should be an array of non-empty strings`);
    } else {
      for (let index = 0; index < warnOnlyChecks.length; index += 1) {
        const item = warnOnlyChecks[index];
        if (typeof item !== 'string' || item.trim().length === 0) {
          errors.push(`${path}.warnOnlyChecks[${index}] should be a non-empty string`);
        }
      }
    }
  }

  if (value.maxFailureLayerRate !== undefined) {
    validateNumberMap(
      value.maxFailureLayerRate,
      `${path}.maxFailureLayerRate`,
      errors,
      (num) => num >= 0 && num <= 1,
      'should be in [0, 1]'
    );
  }

  if (value.maxRecoveryStrategyHits !== undefined) {
    validateNumberMap(
      value.maxRecoveryStrategyHits,
      `${path}.maxRecoveryStrategyHits`,
      errors,
      (num) => num >= 0,
      'should be >= 0'
    );
  }

  if (value.maxComplexDomRegressionReasonHits !== undefined) {
    validateNumberMap(
      value.maxComplexDomRegressionReasonHits,
      `${path}.maxComplexDomRegressionReasonHits`,
      errors,
      (num) => num >= 0,
      'should be >= 0'
    );
  }
};

export const validateSmokeGateThresholdConfig = (value: unknown): string[] => {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return ['root should be an object'];
  }
  pushUnknownKeyErrors(value, ROOT_KEYS, 'root', errors);

  if (value.base !== undefined) {
    validateThresholds(value.base, 'base', errors);
  }
  if (value.profiles !== undefined) {
    if (!isRecord(value.profiles)) {
      errors.push('profiles should be an object');
    } else {
      for (const [profileName, profileValue] of Object.entries(value.profiles)) {
        validateThresholds(profileValue, `profiles.${profileName}`, errors);
      }
    }
  }
  return errors;
};

const mergeNumberMap = (
  current: Record<string, number> | undefined,
  next: Record<string, number> | undefined
): Record<string, number> | undefined => {
  if (!current && !next) {
    return undefined;
  }
  const merged = {
    ...(current ?? {}),
    ...(next ?? {})
  };
  return Object.keys(merged).length > 0 ? merged : undefined;
};

export const mergeSmokeGateThresholds = (
  ...values: Array<Partial<SmokeGateThresholds> | undefined>
): Partial<SmokeGateThresholds> => {
  const merged: Partial<SmokeGateThresholds> = {};
  for (const value of values) {
    if (!value) {
      continue;
    }
    if (typeof value.minTotalPaths === 'number') merged.minTotalPaths = value.minTotalPaths;
    if (typeof value.minAdjustedSuccessRate === 'number') merged.minAdjustedSuccessRate = value.minAdjustedSuccessRate;
    if (typeof value.minDomDetectionCoverage === 'number') merged.minDomDetectionCoverage = value.minDomDetectionCoverage;
    if (typeof value.minComplexDomSuccessRate === 'number') merged.minComplexDomSuccessRate = value.minComplexDomSuccessRate;
    if (typeof value.maxComplexDomRegressionFlags === 'number') {
      merged.maxComplexDomRegressionFlags = value.maxComplexDomRegressionFlags;
    }
    if (typeof value.maxUnblockedFailureRate === 'number') merged.maxUnblockedFailureRate = value.maxUnblockedFailureRate;
    if (typeof value.maxBlockedRate === 'number') merged.maxBlockedRate = value.maxBlockedRate;
    if (typeof value.maxAverageSiteDurationMs === 'number') merged.maxAverageSiteDurationMs = value.maxAverageSiteDurationMs;
    if (typeof value.maxAdjustedRegression === 'number') merged.maxAdjustedRegression = value.maxAdjustedRegression;
    if (typeof value.maxHotBucketCount === 'number') merged.maxHotBucketCount = value.maxHotBucketCount;
    if (typeof value.maxBotSuspectedRate === 'number') merged.maxBotSuspectedRate = value.maxBotSuspectedRate;
    if (typeof value.maxBotSignalCount === 'number') merged.maxBotSignalCount = value.maxBotSignalCount;
    if (Array.isArray(value.warnOnlyChecks)) {
      const sanitized = value.warnOnlyChecks.map((item) => item.trim()).filter((item) => item.length > 0);
      if (sanitized.length > 0) {
        merged.warnOnlyChecks = sanitized;
      } else {
        delete merged.warnOnlyChecks;
      }
    }
    const nextFailureLayerRate = mergeNumberMap(merged.maxFailureLayerRate, value.maxFailureLayerRate);
    if (nextFailureLayerRate) {
      merged.maxFailureLayerRate = nextFailureLayerRate;
    } else {
      delete merged.maxFailureLayerRate;
    }
    const nextRecoveryStrategyHits = mergeNumberMap(merged.maxRecoveryStrategyHits, value.maxRecoveryStrategyHits);
    if (nextRecoveryStrategyHits) {
      merged.maxRecoveryStrategyHits = nextRecoveryStrategyHits;
    } else {
      delete merged.maxRecoveryStrategyHits;
    }
    const nextComplexDomReasonHits = mergeNumberMap(
      merged.maxComplexDomRegressionReasonHits,
      value.maxComplexDomRegressionReasonHits
    );
    if (nextComplexDomReasonHits) {
      merged.maxComplexDomRegressionReasonHits = nextComplexDomReasonHits;
    } else {
      delete merged.maxComplexDomRegressionReasonHits;
    }
  }
  return merged;
};

export const parseSmokeGateThresholdConfig = (value: unknown): SmokeGateThresholdConfig => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const parsed: SmokeGateThresholdConfig = {};
  const base = sanitizeThresholds(raw.base);
  if (Object.keys(base).length > 0) {
    parsed.base = base;
  }
  if (raw.profiles && typeof raw.profiles === 'object' && !Array.isArray(raw.profiles)) {
    const profiles: Record<string, Partial<SmokeGateThresholds>> = {};
    for (const [profile, thresholdValue] of Object.entries(raw.profiles as Record<string, unknown>)) {
      const sanitized = sanitizeThresholds(thresholdValue);
      if (Object.keys(sanitized).length > 0) {
        profiles[profile] = sanitized;
      }
    }
    if (Object.keys(profiles).length > 0) {
      parsed.profiles = profiles;
    }
  }
  return parsed;
};

export const resolveSmokeGateThresholdsByProfile = (
  config: SmokeGateThresholdConfig,
  profile?: string
): Partial<SmokeGateThresholds> => {
  return mergeSmokeGateThresholds(config.base, profile ? config.profiles?.[profile] : undefined);
};
