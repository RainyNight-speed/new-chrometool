import { describe, expect, it } from 'vitest';
import { buildBaselineAuditEntry } from '../../src/smoke/baseline-audit';

describe('buildBaselineAuditEntry', () => {
  it('builds entry with defaults when actor/reason are missing', () => {
    const entry = buildBaselineAuditEntry({
      source: 'bootstrap',
      baselinePath: 'output/real-sites-cn/smoke-baseline.json',
      to: {
        runId: 'run-1',
        generatedAt: '2026-04-16T00:00:00.000Z',
        successRate: 1
      }
    });

    expect(entry.source).toBe('bootstrap');
    expect(entry.actor).toBe('unknown');
    expect(entry.reason).toBe('bootstrap-baseline');
    expect(entry.to.runId).toBe('run-1');
    expect(entry.from).toBeUndefined();
  });

  it('keeps from/to snapshots and custom metadata', () => {
    const entry = buildBaselineAuditEntry({
      updatedAt: '2026-04-16T12:00:00.000Z',
      source: 'cli',
      actor: 'alice',
      reason: 'release-cut',
      baselinePath: '/tmp/smoke-baseline.json',
      from: {
        runId: 'run-old',
        generatedAt: '2026-04-15T12:00:00.000Z',
        successRate: 0.8
      },
      to: {
        runId: 'run-new',
        generatedAt: '2026-04-16T12:00:00.000Z',
        successRate: 0.9,
        adjustedSuccessRate: 0.95
      }
    });

    expect(entry.updatedAt).toBe('2026-04-16T12:00:00.000Z');
    expect(entry.actor).toBe('alice');
    expect(entry.reason).toBe('release-cut');
    expect(entry.from?.runId).toBe('run-old');
    expect(entry.to.runId).toBe('run-new');
    expect(entry.to.adjustedSuccessRate).toBe(0.95);
  });
});
