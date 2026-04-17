import { describe, expect, it } from 'vitest';
import {
  assertUnknownErrorGate,
  isUnknownFailedTraceStep,
  mergeTraceOptionsWithCliArgs,
  parseCliRuntimeArgs
} from '../../src/cli/runtime-controls';
import type { TraceStep } from '../../src/trace/types';

describe('cli runtime controls', () => {
  it('parses trace-level and fail gate flags', () => {
    const args = parseCliRuntimeArgs(['--input', 'request.json', '--trace-level', 'debug', '--fail-on-unknown-error']);
    expect(args.inputPath).toBe('request.json');
    expect(args.traceLevel).toBe('debug');
    expect(args.failOnUnknownError).toBe(true);
  });

  it('throws on invalid trace-level values', () => {
    expect(() => parseCliRuntimeArgs(['--trace-level', 'verbose'])).toThrow(/Invalid --trace-level/);
  });

  it('overrides trace options with CLI trace-level', () => {
    const merged = mergeTraceOptionsWithCliArgs(
      { outputDir: 'output', debug: true },
      { pretty: false, help: false, failOnUnknownError: false, traceLevel: 'minimal' }
    );
    expect(merged.traceLevel).toBe('minimal');
    expect(merged.debug).toBe(false);
    expect(merged.outputDir).toBe('output');
  });

  it('detects unknown failed trace steps and applies fail gate', () => {
    const unknownFailedStep: TraceStep = {
      traceVersion: '1.0.0',
      schema: 'new-chrometool.trace',
      runId: 'run-1',
      stepId: 'run-1-1',
      name: 'safeClick',
      layer: 'action',
      status: 'failed',
      startedAt: '2026-04-17T00:00:00.000Z',
      sessionId: 'run-1',
      pageId: 'page-1',
      actionId: 'safeclick-1',
      details: {
        error: {
          name: 'Error',
          message: 'boom'
        }
      }
    };
    expect(isUnknownFailedTraceStep(unknownFailedStep)).toBe(true);
    expect(() => assertUnknownErrorGate([unknownFailedStep], true)).toThrow(/Unknown trace errors detected/);
    expect(() => assertUnknownErrorGate([unknownFailedStep], false)).not.toThrow();
  });
});
