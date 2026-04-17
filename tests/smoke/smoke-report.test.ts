import { describe, expect, it } from 'vitest';
import {
  buildSmokeRegressionReport,
  renderSmokeRegressionReportMarkdown
} from '../../src/smoke/smoke-report';

describe('smoke report builder', () => {
  it('aggregates gate failures, trends, and template stats', () => {
    const report = buildSmokeRegressionReport({
      latest: {
        totalSites: 3,
        totalPaths: 10,
        adjustedSuccessRate: 0.5,
        blockedTotalPaths: 2,
        averageSiteDurationMs: 9000,
        failedPaths: [{}, {}, {}],
        failureBuckets: {
          TIMEOUT: 2,
          BOT_CHALLENGE: 1
        },
        failureLayers: {
          wait: 2,
          locator: 1
        }
      },
      compare: {
        delta: {
          adjustedSuccessRate: -0.2
        }
      },
      trend: {
        insights: {
          hotBuckets: [{ bucket: 'TIMEOUT', count: 2, rate: 0.2 }],
          risingBuckets: [{ bucket: 'TIMEOUT', prevCount: 0, currentCount: 2, delta: 2 }],
          complexDom: {
            regression: {
              flagged: true,
              reasons: ['COVERAGE_DROP']
            }
          }
        }
      },
      templateSuggestions: {
        suggestions: [
          { templateId: 'cn-antibot-safe' },
          { templateId: 'cn-complex-dom' },
          { templateId: 'unknown-template' }
        ],
        skippedSites: [{}, {}]
      },
      thresholds: {
        minAdjustedSuccessRate: 0.8
      },
      profile: 'ci'
    });

    expect(report.profile).toBe('ci');
    expect(report.overview.blockedRate).toBe(0.2);
    expect(report.gate.pass).toBe(false);
    expect(report.gate.severity).toBe('FAIL');
    expect(report.gate.failedChecks.length).toBeGreaterThan(0);
    expect(report.failures.topBuckets[0]).toEqual({ name: 'TIMEOUT', count: 2 });
    expect(report.trend.complexDomRegressionFlagged).toBe(true);
    expect(report.trend.complexDomRegressionReasons).toEqual(['COVERAGE_DROP']);
    expect(report.templates.byTemplate).toEqual({
      'cn-complex-dom': 1,
      'cn-antibot-safe': 1,
      unknown: 1
    });
    expect(report.templates.skippedSites).toBe(2);
    expect(report.recommendations.length).toBeGreaterThan(0);
  });

  it('renders markdown with key sections', () => {
    const report = buildSmokeRegressionReport({
      latest: {
        totalSites: 1,
        totalPaths: 2,
        adjustedSuccessRate: 1,
        blockedTotalPaths: 0,
        averageSiteDurationMs: 1200,
        failedPaths: [],
        failureBuckets: {},
        failureLayers: {}
      },
      templateSuggestions: {
        suggestions: [],
        skippedSites: []
      }
    });
    const markdown = renderSmokeRegressionReportMarkdown(report);
    expect(markdown).toContain('# Smoke Regression Report');
    expect(markdown).toContain('## Overview');
    expect(markdown).toContain('## Recommendations');
  });
});
