import { describe, expect, it } from 'vitest';
import {
  mergeSmokeGateThresholds,
  parseSmokeGateThresholdConfig,
  resolveSmokeGateThresholdsByProfile,
  validateSmokeGateThresholdConfig
} from '../../src/smoke/smoke-gate-config';

describe('smoke-gate-config', () => {
  it('sanitizes threshold config and drops invalid values', () => {
    const parsed = parseSmokeGateThresholdConfig({
      base: {
        minTotalPaths: 8,
        minAdjustedSuccessRate: 1.2,
        minDomDetectionCoverage: 0.7,
        minComplexDomSuccessRate: 2,
        maxComplexDomRegressionFlags: 1,
        maxComplexDomRegressionReasonHits: {
          COVERAGE_DROP: 0,
          DOWN_STREAK: -1
        },
        maxBotSuspectedRate: 0.4,
        maxBotSignalCount: -2,
        warnOnlyChecks: ['minAdjustedSuccessRate', '', 1],
        maxFailureLayerRate: {
          wait: 0.2,
          invalid: -1
        },
        maxRecoveryStrategyHits: {
          'wait-layer-strategy': 3,
          bad: -1
        }
      },
      profiles: {
        ci: {
          maxBlockedRate: 0.3
        },
        bad: {
          maxBlockedRate: 2
        }
      }
    });

    expect(parsed.base).toEqual({
      minTotalPaths: 8,
      minDomDetectionCoverage: 0.7,
      maxComplexDomRegressionFlags: 1,
      maxComplexDomRegressionReasonHits: {
        COVERAGE_DROP: 0
      },
      maxBotSuspectedRate: 0.4,
      warnOnlyChecks: ['minAdjustedSuccessRate'],
      maxFailureLayerRate: {
        wait: 0.2
      },
      maxRecoveryStrategyHits: {
        'wait-layer-strategy': 3
      }
    });
    expect(parsed.profiles).toEqual({
      ci: {
        maxBlockedRate: 0.3
      }
    });
  });

  it('merges base and profile thresholds with nested map overrides', () => {
    const resolved = resolveSmokeGateThresholdsByProfile(
      {
        base: {
          minTotalPaths: 6,
          maxFailureLayerRate: {
            wait: 0.2,
            locator: 0.1
          },
          maxRecoveryStrategyHits: {
            baseline: 2
          }
        },
        profiles: {
          strict: {
            minAdjustedSuccessRate: 0.75,
            maxFailureLayerRate: {
              wait: 0.1
            },
            maxRecoveryStrategyHits: {
              'wait-layer-strategy': 1
            }
          }
        }
      },
      'strict'
    );

    expect(resolved.minTotalPaths).toBe(6);
    expect(resolved.minAdjustedSuccessRate).toBe(0.75);
    expect(resolved.maxFailureLayerRate).toEqual({
      wait: 0.1,
      locator: 0.1
    });
    expect(resolved.maxRecoveryStrategyHits).toEqual({
      baseline: 2,
      'wait-layer-strategy': 1
    });
  });

  it('supports layered overrides for config thresholds and cli thresholds', () => {
    const merged = mergeSmokeGateThresholds(
      {
        maxFailureLayerRate: {
          wait: 0.2
        },
        minDomDetectionCoverage: 0.5,
        maxComplexDomRegressionFlags: 2,
        maxComplexDomRegressionReasonHits: {
          COVERAGE_DROP: 1
        },
        maxBotSignalCount: 4,
        maxRecoveryStrategyHits: {
          baseline: 1
        }
      },
      {
        maxFailureLayerRate: {
          locator: 0.1
        },
        maxBotSignalCount: 6,
        warnOnlyChecks: ['minAdjustedSuccessRate']
      },
      {
        maxFailureLayerRate: {
          wait: 0.05
        },
        minDomDetectionCoverage: 0.8,
        minComplexDomSuccessRate: 0.45,
        maxComplexDomRegressionFlags: 0,
        maxComplexDomRegressionReasonHits: {
          DOWN_STREAK: 2
        },
        maxBotSuspectedRate: 0.35,
        warnOnlyChecks: ['maxBlockedRate'],
        maxRecoveryStrategyHits: {
          baseline: 3,
          'wait-layer-strategy': 2
        }
      }
    );

    expect(merged.maxFailureLayerRate).toEqual({
      wait: 0.05,
      locator: 0.1
    });
    expect(merged.maxRecoveryStrategyHits).toEqual({
      baseline: 3,
      'wait-layer-strategy': 2
    });
    expect(merged.minDomDetectionCoverage).toBe(0.8);
    expect(merged.minComplexDomSuccessRate).toBe(0.45);
    expect(merged.maxComplexDomRegressionFlags).toBe(0);
    expect(merged.maxComplexDomRegressionReasonHits).toEqual({
      COVERAGE_DROP: 1,
      DOWN_STREAK: 2
    });
    expect(merged.maxBotSignalCount).toBe(6);
    expect(merged.maxBotSuspectedRate).toBe(0.35);
    expect(merged.warnOnlyChecks).toEqual(['maxBlockedRate']);
  });

  it('validates config and reports no errors for valid config', () => {
    const errors = validateSmokeGateThresholdConfig({
      base: {
        minTotalPaths: 6,
        warnOnlyChecks: ['maxBlockedRate'],
        maxFailureLayerRate: {
          wait: 0.2
        }
      },
      profiles: {
        ci: {
          maxBlockedRate: 0.6,
          minComplexDomSuccessRate: 0.4,
          maxBotSuspectedRate: 0.2,
          maxRecoveryStrategyHits: {
            'wait-layer-strategy': 12
          }
        }
      }
    });

    expect(errors).toEqual([]);
  });

  it('fails on unknown keys and invalid number ranges', () => {
    const errors = validateSmokeGateThresholdConfig({
      base: {
        minTotalPaths: 0,
        minDomDetectionCoverage: -0.2,
        maxComplexDomRegressionFlags: -1,
        maxComplexDomRegressionReasonHits: {
          COVERAGE_DROP: -1
        },
        warnOnlyChecks: [1],
        unexpected: true,
        maxBotSignalCount: -1
      },
      profiles: {
        ci: {
          maxFailureLayerRate: {
            wait: 2
          },
          minComplexDomSuccessRate: 2,
          maxBotSuspectedRate: 2
        }
      },
      extra: {}
    });

    expect(errors).toContain('root.extra is not allowed');
    expect(errors).toContain('base.unexpected is not allowed');
    expect(errors).toContain('base.minTotalPaths should be a finite number > 0');
    expect(errors).toContain('base.minDomDetectionCoverage should be in [0, 1]');
    expect(errors).toContain('base.maxComplexDomRegressionFlags should be a finite number >= 0');
    expect(errors).toContain('base.maxComplexDomRegressionReasonHits.COVERAGE_DROP should be >= 0');
    expect(errors).toContain('base.warnOnlyChecks[0] should be a non-empty string');
    expect(errors).toContain('base.maxBotSignalCount should be a finite number >= 0');
    expect(errors).toContain('profiles.ci.maxFailureLayerRate.wait should be in [0, 1]');
    expect(errors).toContain('profiles.ci.minComplexDomSuccessRate should be in [0, 1]');
    expect(errors).toContain('profiles.ci.maxBotSuspectedRate should be in [0, 1]');
  });
});
