import { describe, expect, it } from 'vitest';
import { evaluateSmokeGate } from '../../src/smoke/smoke-gate';

describe('evaluateSmokeGate', () => {
  it('passes when quality and coverage are above thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.8,
        blockedTotalPaths: 2,
        averageSiteDurationMs: 8000,
        failedPaths: [
          { errorBucket: 'BOT_CHALLENGE', flaky: false },
          { errorBucket: 'ELEMENT_NOT_FOUND', flaky: true }
        ]
      }
    });

    expect(result.pass).toBe(true);
    expect(result.severity).toBe('PASS');
    expect(result.metrics.unblockedFailedPathCount).toBe(0);
  });

  it('fails when unblocked failures exceed threshold', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.8,
        blockedTotalPaths: 1,
        averageSiteDurationMs: 8000,
        failedPaths: [
          { errorBucket: 'ELEMENT_NOT_FOUND', flaky: false },
          { errorBucket: 'TIMEOUT', flaky: false },
          { errorBucket: 'BOT_CHALLENGE', flaky: false }
        ]
      },
      thresholds: {
        maxUnblockedFailureRate: 0.1
      }
    });

    expect(result.pass).toBe(false);
    expect(result.severity).toBe('FAIL');
    expect(result.metrics.unblockedFailedPathCount).toBe(2);
    const failureCheck = result.checks.find((item) => item.key === 'maxUnblockedFailureRate');
    expect(failureCheck?.pass).toBe(false);
  });

  it('supports regression check when compare data is provided', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.7,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 9000,
        failedPaths: []
      },
      compare: {
        delta: {
          adjustedSuccessRate: -0.25
        }
      },
      thresholds: {
        maxAdjustedRegression: 0.2
      }
    });

    expect(result.pass).toBe(false);
    const regressionCheck = result.checks.find((item) => item.key === 'maxAdjustedRegression');
    expect(regressionCheck?.pass).toBe(false);
  });

  it('supports failure layer rate thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 1,
        averageSiteDurationMs: 7000,
        failedPaths: [],
        failureLayers: {
          wait: 3,
          locator: 1
        }
      },
      thresholds: {
        maxFailureLayerRate: {
          wait: 0.2,
          locator: 0.2
        }
      }
    });

    expect(result.pass).toBe(false);
    const waitCheck = result.checks.find((item) => item.key === 'maxFailureLayerRate:wait');
    expect(waitCheck?.pass).toBe(false);
    expect(result.metrics.failureLayerRates?.wait).toBe(0.3);
  });

  it('supports recovery strategy hit thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: [],
        recoveryStrategyBuckets: {
          'wait-layer-strategy': 5,
          'fallback-enter': 1
        }
      },
      thresholds: {
        maxRecoveryStrategyHits: {
          'wait-layer-strategy': 3,
          'fallback-enter': 2
        }
      }
    });

    expect(result.pass).toBe(false);
    const strategyCheck = result.checks.find((item) => item.key === 'maxRecoveryStrategyHits:wait-layer-strategy');
    expect(strategyCheck?.pass).toBe(false);
    expect(result.metrics.recoveryStrategyHits?.['wait-layer-strategy']).toBe(5);
  });

  it('supports bot signal thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: [],
        botSignalStats: {
          suspectedPaths: 4,
          totalSignals: 9
        }
      },
      thresholds: {
        maxBotSuspectedRate: 0.3,
        maxBotSignalCount: 8
      }
    });

    expect(result.pass).toBe(false);
    const suspectedCheck = result.checks.find((item) => item.key === 'maxBotSuspectedRate');
    const signalCountCheck = result.checks.find((item) => item.key === 'maxBotSignalCount');
    expect(suspectedCheck?.pass).toBe(false);
    expect(signalCountCheck?.pass).toBe(false);
    expect(result.metrics.botSuspectedRate).toBe(0.4);
    expect(result.metrics.botSignalCount).toBe(9);
  });

  it('supports complex dom thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 12,
        adjustedSuccessRate: 0.92,
        blockedTotalPaths: 1,
        averageSiteDurationMs: 6500,
        failedPaths: [],
        complexDomStats: {
          detectionCoverage: 0.58,
          complex: {
            totalPaths: 5,
            successRate: 0.4
          }
        }
      },
      thresholds: {
        minDomDetectionCoverage: 0.6,
        minComplexDomSuccessRate: 0.5
      }
    });

    expect(result.pass).toBe(false);
    const coverageCheck = result.checks.find((item) => item.key === 'minDomDetectionCoverage');
    const complexCheck = result.checks.find((item) => item.key === 'minComplexDomSuccessRate');
    expect(coverageCheck?.pass).toBe(false);
    expect(complexCheck?.pass).toBe(false);
    expect(result.metrics.domDetectionCoverage).toBe(0.58);
    expect(result.metrics.complexDomSuccessRate).toBe(0.4);
    expect(result.metrics.complexDomPathCount).toBe(5);
  });

  it('fails complex dom threshold when there is no complex-dom sample', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: [],
        complexDomStats: {
          detectionCoverage: 1,
          complex: {
            totalPaths: 0,
            successRate: 1
          }
        }
      },
      thresholds: {
        minComplexDomSuccessRate: 0.7
      }
    });

    expect(result.pass).toBe(false);
    const complexCheck = result.checks.find((item) => item.key === 'minComplexDomSuccessRate');
    expect(complexCheck?.pass).toBe(false);
    expect(Number.isNaN(complexCheck?.actual)).toBe(true);
  });

  it('supports complex dom regression flag thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: []
      },
      trend: {
        insights: {
          complexDom: {
            regression: {
              flagged: true
            }
          }
        }
      },
      thresholds: {
        maxComplexDomRegressionFlags: 0
      }
    });

    expect(result.pass).toBe(false);
    const check = result.checks.find((item) => item.key === 'maxComplexDomRegressionFlags');
    expect(check?.pass).toBe(false);
    expect(check?.actual).toBe(1);
    expect(result.metrics.complexDomRegressionFlagCount).toBe(1);
  });

  it('supports complex dom regression reason thresholds', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.9,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: []
      },
      trend: {
        insights: {
          complexDom: {
            regression: {
              flagged: true,
              reasons: ['COVERAGE_DROP', 'DOWN_STREAK']
            }
          }
        }
      },
      thresholds: {
        maxComplexDomRegressionFlags: 1,
        maxComplexDomRegressionReasonHits: {
          COVERAGE_DROP: 0,
          DOWN_STREAK: 1
        }
      }
    });

    expect(result.pass).toBe(false);
    const coverageCheck = result.checks.find((item) => item.key === 'maxComplexDomRegressionReasonHits:COVERAGE_DROP');
    const streakCheck = result.checks.find((item) => item.key === 'maxComplexDomRegressionReasonHits:DOWN_STREAK');
    expect(coverageCheck?.pass).toBe(false);
    expect(streakCheck?.pass).toBe(true);
    expect(result.metrics.complexDomRegressionReasonHits).toEqual({
      COVERAGE_DROP: 1,
      DOWN_STREAK: 1
    });
  });

  it('supports WARN severity when failed checks are configured as warn-only', () => {
    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 10,
        adjustedSuccessRate: 0.4,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 6000,
        failedPaths: []
      },
      thresholds: {
        minAdjustedSuccessRate: 0.8,
        warnOnlyChecks: ['minAdjustedSuccessRate']
      }
    });

    expect(result.pass).toBe(true);
    expect(result.severity).toBe('WARN');
    expect(result.failedChecks.map((item) => item.key)).toEqual(['minAdjustedSuccessRate']);
    expect(result.warnedChecks.map((item) => item.key)).toEqual(['minAdjustedSuccessRate']);
    expect(result.hardFailedChecks).toHaveLength(0);
  });
});
