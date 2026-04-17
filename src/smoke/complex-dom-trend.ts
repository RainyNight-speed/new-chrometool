export interface ComplexDomTrendRun {
  runId: string;
  generatedAt: string;
  complexDomPathCount: number;
  complexDomSuccessRate: number;
  domDetectionCoverage: number;
  mixedDomPathCount?: number;
  mixedDomSuccessRate?: number;
}

export interface ComplexDomTrendThresholds {
  minSamplePaths: number;
  minMixedDomSamplePaths: number;
  minMixedDomPassRate: number;
  watchWindow: number;
  regressionDropRate: number;
  regressionCoverageDrop: number;
  regressionDownStreak: number;
}

export interface ComplexDomTrendInsights {
  thresholds: ComplexDomTrendThresholds;
  latest: {
    runId: string | null;
    generatedAt: string | null;
    pathCount: number;
    successRate: number;
    detectionCoverage: number;
    hasEnoughSample: boolean;
  };
  baselineWindow: {
    runCount: number;
    avgSuccessRate: number;
    avgDetectionCoverage: number;
  };
  deltas: {
    successRateFromPrev: number | null;
    successRateFromWindowAvg: number | null;
    detectionCoverageFromPrev: number | null;
  };
  mixedDom: {
    pathCount: number;
    successRate: number;
    hasEnoughSample: boolean;
    pass: boolean;
  };
  downStreak: number;
  regression: {
    flagged: boolean;
    reasons: string[];
  };
}

const DEFAULT_THRESHOLDS: ComplexDomTrendThresholds = {
  minSamplePaths: 2,
  minMixedDomSamplePaths: 1,
  minMixedDomPassRate: 0.6,
  watchWindow: 5,
  regressionDropRate: 0.15,
  regressionCoverageDrop: 0.2,
  regressionDownStreak: 2
};

const round2 = (value: number): number => Number(value.toFixed(2));
const round4 = (value: number): number => Number(value.toFixed(4));

const average = (values: number[]): number => {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, item) => sum + item, 0) / values.length;
};

const clampThresholds = (thresholds?: Partial<ComplexDomTrendThresholds>): ComplexDomTrendThresholds => {
  const raw = { ...DEFAULT_THRESHOLDS, ...(thresholds ?? {}) };
  return {
    minSamplePaths: Number.isFinite(raw.minSamplePaths) && raw.minSamplePaths > 0
      ? Math.floor(raw.minSamplePaths)
      : DEFAULT_THRESHOLDS.minSamplePaths,
    minMixedDomSamplePaths: Number.isFinite(raw.minMixedDomSamplePaths) && raw.minMixedDomSamplePaths > 0
      ? Math.floor(raw.minMixedDomSamplePaths)
      : DEFAULT_THRESHOLDS.minMixedDomSamplePaths,
    minMixedDomPassRate: Number.isFinite(raw.minMixedDomPassRate) && raw.minMixedDomPassRate >= 0
      ? raw.minMixedDomPassRate
      : DEFAULT_THRESHOLDS.minMixedDomPassRate,
    watchWindow: Number.isFinite(raw.watchWindow) && raw.watchWindow > 0
      ? Math.floor(raw.watchWindow)
      : DEFAULT_THRESHOLDS.watchWindow,
    regressionDropRate: Number.isFinite(raw.regressionDropRate) && raw.regressionDropRate >= 0
      ? raw.regressionDropRate
      : DEFAULT_THRESHOLDS.regressionDropRate,
    regressionCoverageDrop: Number.isFinite(raw.regressionCoverageDrop) && raw.regressionCoverageDrop >= 0
      ? raw.regressionCoverageDrop
      : DEFAULT_THRESHOLDS.regressionCoverageDrop,
    regressionDownStreak: Number.isFinite(raw.regressionDownStreak) && raw.regressionDownStreak > 0
      ? Math.floor(raw.regressionDownStreak)
      : DEFAULT_THRESHOLDS.regressionDownStreak
  };
};

const computeDownStreak = (runs: ComplexDomTrendRun[]): number => {
  if (runs.length < 2) {
    return 0;
  }
  let streak = 0;
  for (let index = runs.length - 1; index > 0; index -= 1) {
    const current = runs[index];
    const previous = runs[index - 1];
    if (!current || !previous) {
      break;
    }
    if (current.complexDomSuccessRate < previous.complexDomSuccessRate) {
      streak += 1;
      continue;
    }
    break;
  }
  return streak;
};

export const buildComplexDomTrendInsights = (
  runs: ComplexDomTrendRun[],
  thresholds?: Partial<ComplexDomTrendThresholds>
): ComplexDomTrendInsights => {
  const resolved = clampThresholds(thresholds);
  const latest = runs.at(-1) ?? null;
  const validRuns = runs.filter((run) => run.complexDomPathCount >= resolved.minSamplePaths);
  const latestValid = validRuns.at(-1) ?? null;
  const previousValid = validRuns.length > 1 ? (validRuns.at(-2) ?? null) : null;
  const windowRuns = validRuns.slice(-resolved.watchWindow);
  const avgSuccessRate = average(windowRuns.map((run) => run.complexDomSuccessRate));
  const avgDetectionCoverage = average(windowRuns.map((run) => run.domDetectionCoverage));
  const downStreak = computeDownStreak(validRuns);

  const successRateFromPrev = latestValid && previousValid
    ? latestValid.complexDomSuccessRate - previousValid.complexDomSuccessRate
    : null;
  const successRateFromWindowAvg = latestValid
    ? latestValid.complexDomSuccessRate - avgSuccessRate
    : null;
  const detectionCoverageFromPrev = latestValid && previousValid
    ? latestValid.domDetectionCoverage - previousValid.domDetectionCoverage
    : null;

  const reasons: string[] = [];
  if (successRateFromPrev !== null && successRateFromPrev <= -resolved.regressionDropRate) {
    reasons.push('DROP_FROM_PREV');
  }
  if (successRateFromWindowAvg !== null && successRateFromWindowAvg <= -resolved.regressionDropRate) {
    reasons.push('DROP_FROM_WINDOW_AVG');
  }
  if (detectionCoverageFromPrev !== null && detectionCoverageFromPrev <= -resolved.regressionCoverageDrop) {
    reasons.push('COVERAGE_DROP');
  }
  if (downStreak >= resolved.regressionDownStreak) {
    reasons.push('DOWN_STREAK');
  }
  const mixedDomPathCount = latest?.mixedDomPathCount ?? 0;
  const mixedDomSuccessRate = latest?.mixedDomSuccessRate ?? 1;
  const mixedDomHasEnoughSample = mixedDomPathCount >= resolved.minMixedDomSamplePaths;
  const mixedDomPass = mixedDomHasEnoughSample
    ? mixedDomSuccessRate >= resolved.minMixedDomPassRate
    : true;
  if (!mixedDomPass) {
    reasons.push('MIXED_DOM_PASS_RATE_LOW');
  }

  const latestHasEnoughSample = latest !== null && latest.complexDomPathCount >= resolved.minSamplePaths;
  return {
    thresholds: resolved,
    latest: {
      runId: latest?.runId ?? null,
      generatedAt: latest?.generatedAt ?? null,
      pathCount: latest?.complexDomPathCount ?? 0,
      successRate: latest ? round4(latest.complexDomSuccessRate) : 0,
      detectionCoverage: latest ? round4(latest.domDetectionCoverage) : 0,
      hasEnoughSample: latestHasEnoughSample
    },
    baselineWindow: {
      runCount: windowRuns.length,
      avgSuccessRate: round4(avgSuccessRate),
      avgDetectionCoverage: round4(avgDetectionCoverage)
    },
    deltas: {
      successRateFromPrev: successRateFromPrev === null ? null : round4(successRateFromPrev),
      successRateFromWindowAvg: successRateFromWindowAvg === null ? null : round4(successRateFromWindowAvg),
      detectionCoverageFromPrev: detectionCoverageFromPrev === null ? null : round4(detectionCoverageFromPrev)
    },
    mixedDom: {
      pathCount: mixedDomPathCount,
      successRate: round4(mixedDomSuccessRate),
      hasEnoughSample: mixedDomHasEnoughSample,
      pass: mixedDomPass
    },
    downStreak,
    regression: {
      flagged: reasons.length > 0,
      reasons
    }
  };
};

export const DEFAULT_COMPLEX_DOM_TREND_THRESHOLDS = {
  minSamplePaths: DEFAULT_THRESHOLDS.minSamplePaths,
  minMixedDomSamplePaths: DEFAULT_THRESHOLDS.minMixedDomSamplePaths,
  minMixedDomPassRate: round2(DEFAULT_THRESHOLDS.minMixedDomPassRate),
  watchWindow: DEFAULT_THRESHOLDS.watchWindow,
  regressionDropRate: round2(DEFAULT_THRESHOLDS.regressionDropRate),
  regressionCoverageDrop: round2(DEFAULT_THRESHOLDS.regressionCoverageDrop),
  regressionDownStreak: DEFAULT_THRESHOLDS.regressionDownStreak
} satisfies ComplexDomTrendThresholds;
