import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TraceRecorder } from '../../src/trace/trace-recorder';

const readJsonLines = async (filePath: string): Promise<Array<Record<string, unknown>>> => {
  const raw = await fs.readFile(filePath, 'utf8');
  return raw
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
};

describe('TraceRecorder schema v1', () => {
  it('writes schema/version and inferred layer into trace lines', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'new-chrometool-trace-'));
    const recorder = new TraceRecorder({ outputDir, runId: 'trace-schema-v1-test' });

    const actionStep = recorder.startStep('safeClick', '#submit');
    recorder.endStep(actionStep, 'success', { score: 9 });

    await recorder.flush();

    const tracePath = path.join(outputDir, 'trace-schema-v1-test.trace.jsonl');
    const lines = await readJsonLines(tracePath);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.traceVersion).toBe('1.0.0');
    expect(lines[0]?.schema).toBe('new-chrometool.trace');
    expect(lines[0]?.runId).toBe('trace-schema-v1-test');
    expect(lines[0]?.layer).toBe('action');
    expect(lines[0]?.sessionId).toBe('trace-schema-v1-test');
    expect(lines[0]?.pageId).toBe('page-unknown');
    expect(lines[0]?.actionId).toBe('safeclick-1');
    expect(typeof lines[0]?.stepId).toBe('string');
    expect(typeof lines[0]?.durationMs).toBe('number');
  });

  it('persists explicit recovery metadata when provided', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'new-chrometool-trace-'));
    const recorder = new TraceRecorder({ outputDir, runId: 'trace-recovery-meta-test' });

    const recoveryStep = recorder.startStep(
      'recovery',
      'safeFill',
      { code: 'ELEMENT_NOT_FOUND' },
      { layer: 'recovery', attempt: 2, maxAttempts: 3, actionId: 'safeFill-2' }
    );
    recorder.endStep(recoveryStep, 'success');

    await recorder.flush();

    const tracePath = path.join(outputDir, 'trace-recovery-meta-test.trace.jsonl');
    const lines = await readJsonLines(tracePath);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.layer).toBe('recovery');
    expect(lines[0]?.attempt).toBe(2);
    expect(lines[0]?.maxAttempts).toBe(3);
    expect(lines[0]?.actionId).toBe('safeFill-2');
  });

  it('filters non-essential details when trace level is minimal', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'new-chrometool-trace-'));
    const recorder = new TraceRecorder({ outputDir, runId: 'trace-minimal-level-test' });

    const step = recorder.startStep('safeClick', '#submit', {
      selector: '#submit',
      largePayload: { foo: 'bar' },
      candidates: ['a', 'b']
    });
    recorder.endStep(step, 'failed', {
      layer: 'action',
      error: {
        name: 'AutomationError',
        code: 'UI_NOT_UPDATED',
        message: 'Post-click state not observed',
        details: { hidden: true }
      }
    });
    await recorder.flush();

    const tracePath = path.join(outputDir, 'trace-minimal-level-test.trace.jsonl');
    const lines = await readJsonLines(tracePath);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.traceVersion).toBe('1.0.0');
    expect(lines[0]?.details).toEqual({
      selector: '#submit',
      layer: 'action',
      error: {
        name: 'AutomationError',
        code: 'UI_NOT_UPDATED',
        message: 'Post-click state not observed'
      }
    });
  });

  it('keeps full details when trace level is debug', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'new-chrometool-trace-'));
    const recorder = new TraceRecorder({ outputDir, runId: 'trace-debug-level-test', traceLevel: 'debug' });

    const step = recorder.startStep('safeClick', '#submit', {
      selector: '#submit',
      candidates: ['a', 'b']
    });
    recorder.endStep(step, 'success', {
      reasons: ['exact selector', 'visible'],
      score: 9
    });
    await recorder.flush();

    const tracePath = path.join(outputDir, 'trace-debug-level-test.trace.jsonl');
    const lines = await readJsonLines(tracePath);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.details).toEqual({
      selector: '#submit',
      candidates: ['a', 'b'],
      reasons: ['exact selector', 'visible'],
      score: 9
    });
  });

  it('allows runtime page identity updates for next steps', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'new-chrometool-trace-'));
    const recorder = new TraceRecorder({ outputDir, runId: 'trace-page-id-test' });

    recorder.setPageId('target-page-42');
    const actionStep = recorder.startStep('safeFill', '#q');
    recorder.endStep(actionStep, 'success');
    await recorder.flush();

    const tracePath = path.join(outputDir, 'trace-page-id-test.trace.jsonl');
    const lines = await readJsonLines(tracePath);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.pageId).toBe('target-page-42');
    expect(lines[0]?.sessionId).toBe('trace-page-id-test');
  });
});
