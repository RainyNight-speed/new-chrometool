import { describe, expect, it } from 'vitest';
import { parseTraceJsonLines, parseTraceStep } from '../../src/trace/trace-parser';

describe('trace-parser', () => {
  it('fills v1 identity defaults when legacy trace fields are missing', () => {
    const step = parseTraceStep(
      {
        runId: 'legacy-run',
        stepId: 'legacy-run-1',
        name: 'safeClick',
        startedAt: '2026-04-17T00:00:00.000Z',
        status: 'success'
      },
      {
        runId: 'legacy-run',
        sequence: 1
      }
    );

    expect(step.traceVersion).toBe('0.9.0-legacy');
    expect(step.schema).toBe('new-chrometool.trace');
    expect(step.sessionId).toBe('legacy-run');
    expect(step.pageId).toBe('page-unknown');
    expect(step.actionId).toBe('safeclick-1');
  });

  it('keeps v1 fields unchanged while parsing jsonl content', () => {
    const content = [
      JSON.stringify({
        traceVersion: '1.0.0',
        schema: 'new-chrometool.trace',
        runId: 'run-1',
        stepId: 'run-1-1',
        name: 'flow:search',
        layer: 'action',
        startedAt: '2026-04-17T00:00:00.000Z',
        endedAt: '2026-04-17T00:00:01.000Z',
        durationMs: 1000,
        status: 'success',
        sessionId: 'session-1',
        pageId: 'page-1',
        actionId: 'flow-search-1'
      })
    ].join('\n');
    const steps = parseTraceJsonLines(content, { runId: 'run-1' });
    expect(steps).toHaveLength(1);
    expect(steps[0]?.traceVersion).toBe('1.0.0');
    expect(steps[0]?.schema).toBe('new-chrometool.trace');
    expect(steps[0]?.sessionId).toBe('session-1');
    expect(steps[0]?.pageId).toBe('page-1');
    expect(steps[0]?.actionId).toBe('flow-search-1');
  });
});
