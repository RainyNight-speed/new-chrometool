import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_OUTPUT_DIR } from '../shared/paths';
import { inferTraceLayerByStepName } from './layer';
import { TRACE_SCHEMA_NAME, TRACE_SCHEMA_VERSION } from './schema';
import type { TraceLevel, TraceOptions, TraceStep, TraceStatus, TraceStepMeta } from './types';

export class TraceRecorder {
  private readonly enabled: boolean;
  private readonly outputDir: string;
  private readonly runId: string;
  private readonly traceLevel: TraceLevel;
  private readonly debug: boolean;
  private readonly steps: TraceStep[] = [];
  private sessionId: string;
  private pageId: string;
  private sequence = 0;
  private readonly actionSequenceByName = new Map<string, number>();

  constructor(options: TraceOptions = {}) {
    this.enabled = options.enabled ?? true;
    this.outputDir = options.outputDir ?? DEFAULT_OUTPUT_DIR;
    this.runId = options.runId ?? `run-${Date.now()}`;
    this.sessionId = options.sessionId ?? this.runId;
    this.pageId = options.pageId ?? 'page-unknown';
    this.traceLevel = options.traceLevel ?? (options.debug === true ? 'debug' : 'minimal');
    this.debug = options.debug ?? this.traceLevel === 'debug';
  }

  private buildActionId(name: string): string {
    const sequence = (this.actionSequenceByName.get(name) ?? 0) + 1;
    this.actionSequenceByName.set(name, sequence);
    const normalizedName = name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/(^-+|-+$)/g, '').toLowerCase();
    return `${normalizedName || 'step'}-${sequence}`;
  }

  private toMinimalError(value: unknown): Record<string, unknown> | undefined {
    if (typeof value === 'string' && value.length > 0) {
      return { message: value };
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    const data = value as Record<string, unknown>;
    const minimal: Record<string, unknown> = {};
    if (typeof data.name === 'string' && data.name.length > 0) {
      minimal.name = data.name;
    }
    if (typeof data.message === 'string' && data.message.length > 0) {
      minimal.message = data.message;
    }
    if (typeof data.code === 'string' && data.code.length > 0) {
      minimal.code = data.code;
    }
    return Object.keys(minimal).length > 0 ? minimal : undefined;
  }

  private toMinimalDetails(details?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (!details) {
      return undefined;
    }
    if (this.traceLevel === 'debug') {
      return details;
    }
    const minimal: Record<string, unknown> = {};
    const scalarKeys = ['code', 'layer', 'strategyId', 'waitMs', 'selector', 'attempt', 'maxAttempts'];
    for (const key of scalarKeys) {
      const value = details[key];
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        minimal[key] = value;
      }
    }
    if (Object.prototype.hasOwnProperty.call(details, 'error')) {
      const error = this.toMinimalError(details.error);
      if (error) {
        minimal.error = error;
      }
    }
    return Object.keys(minimal).length > 0 ? minimal : undefined;
  }

  public startStep(
    name: string,
    target?: string,
    details?: Record<string, unknown>,
    meta?: TraceStepMeta
  ): TraceStep {
    this.sequence += 1;
    const step: TraceStep = {
      traceVersion: TRACE_SCHEMA_VERSION,
      schema: TRACE_SCHEMA_NAME,
      runId: this.runId,
      stepId: `${this.runId}-${this.sequence}`,
      name,
      layer: meta?.layer ?? inferTraceLayerByStepName(name),
      startedAt: new Date().toISOString(),
      status: 'pending',
      sessionId: meta?.sessionId ?? this.sessionId,
      pageId: meta?.pageId ?? this.pageId,
      actionId: meta?.actionId ?? this.buildActionId(name)
    };
    if (target) {
      step.target = target;
    }
    const normalizedDetails = this.toMinimalDetails(details);
    if (normalizedDetails) {
      step.details = normalizedDetails;
    }
    if (typeof meta?.attempt === 'number') {
      step.attempt = meta.attempt;
    }
    if (typeof meta?.maxAttempts === 'number') {
      step.maxAttempts = meta.maxAttempts;
    }
    this.steps.push(step);
    return step;
  }

  public endStep(step: TraceStep, status: TraceStatus, details?: Record<string, unknown>): void {
    step.status = status;
    step.endedAt = new Date().toISOString();
    step.durationMs = Date.parse(step.endedAt) - Date.parse(step.startedAt);
    const normalizedDetails = this.toMinimalDetails(details);
    if (normalizedDetails) {
      step.details = step.details ? { ...step.details, ...normalizedDetails } : normalizedDetails;
    }
  }

  public getSteps(): TraceStep[] {
    return [...this.steps];
  }

  public getRunId(): string {
    return this.runId;
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  public getPageId(): string {
    return this.pageId;
  }

  public setSessionId(sessionId: string): void {
    if (sessionId.length > 0) {
      this.sessionId = sessionId;
    }
  }

  public setPageId(pageId: string): void {
    if (pageId.length > 0) {
      this.pageId = pageId;
    }
  }

  public getOutputDir(): string {
    return this.outputDir;
  }

  public isDebug(): boolean {
    return this.debug;
  }

  public getTraceLevel(): TraceLevel {
    return this.traceLevel;
  }

  public getSchemaVersion(): string {
    return TRACE_SCHEMA_VERSION;
  }

  public async flush(): Promise<void> {
    if (!this.enabled) {
      return;
    }
    await fs.mkdir(this.outputDir, { recursive: true });
    const filePath = path.join(this.outputDir, `${this.runId}.trace.jsonl`);
    const lines = this.steps.map((step) => JSON.stringify(step)).join('\n');
    await fs.writeFile(filePath, lines + (lines.length ? '\n' : ''), 'utf8');

    const reportPath = path.join(this.outputDir, `${this.runId}.report.json`);
    const summary = {
      schema: TRACE_SCHEMA_NAME,
      traceVersion: TRACE_SCHEMA_VERSION,
      traceLevel: this.traceLevel,
      runId: this.runId,
      sessionId: this.sessionId,
      pageId: this.pageId,
      totalSteps: this.steps.length,
      failedSteps: this.steps.filter((step) => step.status === 'failed').length,
      startedAt: this.steps[0]?.startedAt,
      endedAt: this.steps[this.steps.length - 1]?.endedAt,
      steps: this.steps.map((step) => ({
        name: step.name,
        layer: step.layer,
        status: step.status,
        durationMs: step.durationMs,
        target: step.target,
        sessionId: step.sessionId,
        pageId: step.pageId,
        actionId: step.actionId
      }))
    };
    await fs.writeFile(reportPath, JSON.stringify(summary, null, 2), 'utf8');
  }
}
