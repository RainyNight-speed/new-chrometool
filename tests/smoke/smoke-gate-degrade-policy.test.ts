import { describe, expect, it } from 'vitest';
import { DEFAULT_SMOKE_GATE_THRESHOLDS, evaluateSmokeGate } from '../../src/smoke/smoke-gate';
import {
  applySmokeGateDegradeMode,
  collectSmokeGateCheckKeys,
  parseSmokeGateDegradeMode
} from '../../src/smoke/smoke-gate-degrade-policy';

describe('smoke-gate-degrade-policy', () => {
  it('keeps warnOnlyChecks unchanged in strict mode', () => {
    const thresholds = applySmokeGateDegradeMode(
      {
        ...DEFAULT_SMOKE_GATE_THRESHOLDS,
        warnOnlyChecks: ['maxBlockedRate']
      },
      'strict'
    );

    expect(thresholds.warnOnlyChecks).toEqual(['maxBlockedRate']);
  });

  it('adds anti-bot related warn-only checks in warn mode', () => {
    const thresholds = applySmokeGateDegradeMode(
      {
        ...DEFAULT_SMOKE_GATE_THRESHOLDS,
        maxBotSuspectedRate: 0.2,
        maxBotSignalCount: 5,
        warnOnlyChecks: ['minAdjustedSuccessRate']
      },
      'warn'
    );

    expect(thresholds.warnOnlyChecks).toEqual([
      'minAdjustedSuccessRate',
      'maxBlockedRate',
      'maxBotSuspectedRate',
      'maxBotSignalCount',
      'maxFailureLayerRate:wait'
    ]);
  });

  it('maps all enabled checks to warn-only in observe mode', () => {
    const effectiveThresholds = applySmokeGateDegradeMode(
      {
        ...DEFAULT_SMOKE_GATE_THRESHOLDS,
        minDomDetectionCoverage: 0.9,
        maxBotSignalCount: 0,
        maxFailureLayerRate: {
          wait: 0.1
        },
        maxRecoveryStrategyHits: {
          'wait-layer-strategy': 0
        }
      },
      'observe'
    );

    const expectedWarnOnly = collectSmokeGateCheckKeys(effectiveThresholds);
    expect(effectiveThresholds.warnOnlyChecks).toEqual(expectedWarnOnly);

    const result = evaluateSmokeGate({
      latest: {
        totalPaths: 4,
        adjustedSuccessRate: 0.1,
        blockedTotalPaths: 4,
        averageSiteDurationMs: 50000,
        failedPaths: [{ errorBucket: 'ELEMENT_NOT_FOUND', flaky: false }],
        botSignalStats: {
          suspectedPaths: 3,
          totalSignals: 6
        },
        failureLayers: {
          wait: 3
        },
        recoveryStrategyBuckets: {
          'wait-layer-strategy': 2
        },
        complexDomStats: {
          detectionCoverage: 0.1,
          complex: {
            totalPaths: 2,
            successRate: 0
          }
        }
      },
      thresholds: effectiveThresholds
    });

    expect(result.severity).toBe('WARN');
    expect(result.pass).toBe(true);
    expect(result.hardFailedChecks).toHaveLength(0);
    expect(result.failedChecks.length).toBeGreaterThan(0);
  });

  it('parses supported degrade modes', () => {
    expect(parseSmokeGateDegradeMode(undefined)).toBeUndefined();
    expect(parseSmokeGateDegradeMode('strict')).toBe('strict');
    expect(parseSmokeGateDegradeMode('warn')).toBe('warn');
    expect(parseSmokeGateDegradeMode('observe')).toBe('observe');
    expect(() => parseSmokeGateDegradeMode('bad')).toThrow('Invalid degrade mode');
  });
});
