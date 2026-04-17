import { describe, expect, it } from 'vitest';
import { pruneSmokeHistory } from '../../src/smoke/history-retention';

describe('pruneSmokeHistory', () => {
  it('keeps all entries when no policy is provided', () => {
    const history = [
      { runId: 'run-1', generatedAt: '2026-04-10T00:00:00.000Z', reportPath: 'a.json' },
      { runId: 'run-2', generatedAt: '2026-04-11T00:00:00.000Z', reportPath: 'b.json' }
    ];
    const result = pruneSmokeHistory(history);
    expect(result.kept).toHaveLength(2);
    expect(result.removed).toHaveLength(0);
    expect(result.summary.removedCount).toBe(0);
  });

  it('keeps by count and days using union policy', () => {
    const nowMs = Date.parse('2026-04-16T00:00:00.000Z');
    const history = [
      { runId: 'run-1', generatedAt: '2026-04-01T00:00:00.000Z', reportPath: 'r1.json' },
      { runId: 'run-2', generatedAt: '2026-04-14T00:00:00.000Z', reportPath: 'r2.json' },
      { runId: 'run-3', generatedAt: '2026-04-15T00:00:00.000Z', reportPath: 'r3.json' },
      { runId: 'run-4', generatedAt: '2026-04-16T00:00:00.000Z', reportPath: 'r4.json' }
    ];
    const result = pruneSmokeHistory(history, {
      keepDays: 1,
      keepCount: 2,
      nowMs
    });

    expect(result.kept.map((item) => item.runId)).toEqual(['run-3', 'run-4']);
    expect(result.removed.map((item) => item.runId)).toEqual(['run-1', 'run-2']);
    expect(result.staleReportPaths).toEqual(['r1.json', 'r2.json']);
    expect(result.summary.keepDays).toBe(1);
    expect(result.summary.keepCount).toBe(2);
  });

  it('keeps entries with invalid generatedAt for safety under keepDays policy', () => {
    const nowMs = Date.parse('2026-04-16T00:00:00.000Z');
    const history = [
      { runId: 'run-1', generatedAt: 'invalid-date', reportPath: 'r1.json' },
      { runId: 'run-2', generatedAt: '2026-04-10T00:00:00.000Z', reportPath: 'r2.json' }
    ];
    const result = pruneSmokeHistory(history, { keepDays: 1, nowMs });
    expect(result.kept.map((item) => item.runId)).toEqual(['run-1']);
    expect(result.removed.map((item) => item.runId)).toEqual(['run-2']);
  });
});
