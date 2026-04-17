import { describe, expect, it } from 'vitest';
import { buildComplexDomTrendInsights } from '../../src/smoke/complex-dom-trend';

describe('complex-dom-trend', () => {
  it('flags regression when latest complex-dom success drops sharply', () => {
    const insights = buildComplexDomTrendInsights([
      {
        runId: 'run-a',
        generatedAt: '2026-04-15T00:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.9,
        domDetectionCoverage: 1
      },
      {
        runId: 'run-b',
        generatedAt: '2026-04-15T01:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.65,
        domDetectionCoverage: 0.95
      }
    ]);

    expect(insights.regression.flagged).toBe(true);
    expect(insights.regression.reasons).toContain('DROP_FROM_PREV');
    expect(insights.deltas.successRateFromPrev).toBe(-0.25);
  });

  it('flags regression when down streak reaches threshold', () => {
    const insights = buildComplexDomTrendInsights([
      {
        runId: 'run-a',
        generatedAt: '2026-04-15T00:00:00.000Z',
        complexDomPathCount: 3,
        complexDomSuccessRate: 0.92,
        domDetectionCoverage: 1
      },
      {
        runId: 'run-b',
        generatedAt: '2026-04-15T01:00:00.000Z',
        complexDomPathCount: 3,
        complexDomSuccessRate: 0.86,
        domDetectionCoverage: 1
      },
      {
        runId: 'run-c',
        generatedAt: '2026-04-15T02:00:00.000Z',
        complexDomPathCount: 3,
        complexDomSuccessRate: 0.8,
        domDetectionCoverage: 1
      }
    ]);

    expect(insights.regression.flagged).toBe(true);
    expect(insights.regression.reasons).toContain('DOWN_STREAK');
    expect(insights.downStreak).toBe(2);
  });

  it('does not flag when latest run has insufficient complex-dom sample', () => {
    const insights = buildComplexDomTrendInsights([
      {
        runId: 'run-a',
        generatedAt: '2026-04-15T00:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.9,
        domDetectionCoverage: 1
      },
      {
        runId: 'run-b',
        generatedAt: '2026-04-15T01:00:00.000Z',
        complexDomPathCount: 1,
        complexDomSuccessRate: 0.2,
        domDetectionCoverage: 1
      }
    ]);

    expect(insights.latest.hasEnoughSample).toBe(false);
    expect(insights.regression.flagged).toBe(false);
  });

  it('flags coverage drop when detection coverage regresses sharply', () => {
    const insights = buildComplexDomTrendInsights([
      {
        runId: 'run-a',
        generatedAt: '2026-04-15T00:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.85,
        domDetectionCoverage: 0.9
      },
      {
        runId: 'run-b',
        generatedAt: '2026-04-15T01:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.82,
        domDetectionCoverage: 0.6
      }
    ]);

    expect(insights.regression.flagged).toBe(true);
    expect(insights.regression.reasons).toContain('COVERAGE_DROP');
    expect(insights.deltas.detectionCoverageFromPrev).toBe(-0.3);
  });

  it('flags mixed-DOM pass-rate regression when mixed sample exists but pass rate is low', () => {
    const insights = buildComplexDomTrendInsights([
      {
        runId: 'run-a',
        generatedAt: '2026-04-15T00:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.9,
        domDetectionCoverage: 1,
        mixedDomPathCount: 2,
        mixedDomSuccessRate: 1
      },
      {
        runId: 'run-b',
        generatedAt: '2026-04-15T01:00:00.000Z',
        complexDomPathCount: 4,
        complexDomSuccessRate: 0.88,
        domDetectionCoverage: 1,
        mixedDomPathCount: 2,
        mixedDomSuccessRate: 0.4
      }
    ], {
      minMixedDomSamplePaths: 1,
      minMixedDomPassRate: 0.6
    });

    expect(insights.mixedDom.hasEnoughSample).toBe(true);
    expect(insights.mixedDom.pass).toBe(false);
    expect(insights.regression.reasons).toContain('MIXED_DOM_PASS_RATE_LOW');
  });
});
