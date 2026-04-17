import { inferTraceLayerByStepName } from './layer';
import { TRACE_LEGACY_VERSION, TRACE_SCHEMA_NAME } from './schema';
import type { TraceLayer, TraceStatus, TraceStep } from './types';

const traceStatuses: TraceStatus[] = ['pending', 'success', 'failed'];
const traceLayers: TraceLayer[] = ['locator', 'readiness', 'action', 'wait', 'recovery', 'unknown'];

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const asString = (value: unknown): string | undefined => {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
};

const asNumber = (value: unknown): number | undefined => {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

const asStatus = (value: unknown): TraceStatus | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  return traceStatuses.find((item) => item === value);
};

const asLayer = (value: unknown): TraceLayer | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  return traceLayers.find((item) => item === value);
};

const asDetails = (value: unknown): Record<string, unknown> | undefined => {
  return isRecord(value) ? value : undefined;
};

const sanitizeName = (value: string): string => {
  const normalized = value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/(^-+|-+$)/g, '').toLowerCase();
  return normalized.length > 0 ? normalized : 'step';
};

const buildActionId = (name: string, sequence: number): string => {
  return `${sanitizeName(name)}-${sequence}`;
};

export interface ParseTraceStepOptions {
  runId: string;
  sequence: number;
  sessionId?: string;
  pageId?: string;
}

export const parseTraceStep = (input: unknown, options: ParseTraceStepOptions): TraceStep => {
  const data = isRecord(input) ? input : {};
  const name = asString(data.name) ?? 'unknown';
  const runId = asString(data.runId) ?? options.runId;
  const stepId = asString(data.stepId) ?? `${runId}-${options.sequence}`;
  const layer = asLayer(data.layer) ?? inferTraceLayerByStepName(name);
  const status = asStatus(data.status) ?? 'pending';
  const sessionId = asString(data.sessionId) ?? options.sessionId ?? runId;
  const pageId = asString(data.pageId) ?? options.pageId ?? 'page-unknown';
  const actionId = asString(data.actionId) ?? buildActionId(name, options.sequence);

  const parsed: TraceStep = {
    traceVersion: asString(data.traceVersion) ?? TRACE_LEGACY_VERSION,
    schema: asString(data.schema) ?? TRACE_SCHEMA_NAME,
    runId,
    stepId,
    name,
    layer,
    startedAt: asString(data.startedAt) ?? new Date(0).toISOString(),
    status,
    sessionId,
    pageId,
    actionId
  };

  const target = asString(data.target);
  if (target) {
    parsed.target = target;
  }

  const endedAt = asString(data.endedAt);
  if (endedAt) {
    parsed.endedAt = endedAt;
  }

  const durationMs = asNumber(data.durationMs);
  if (typeof durationMs === 'number') {
    parsed.durationMs = durationMs;
  }

  const attempt = asNumber(data.attempt);
  if (typeof attempt === 'number') {
    parsed.attempt = attempt;
  }

  const maxAttempts = asNumber(data.maxAttempts);
  if (typeof maxAttempts === 'number') {
    parsed.maxAttempts = maxAttempts;
  }

  const details = asDetails(data.details);
  if (details) {
    parsed.details = details;
  }

  return parsed;
};

export interface ParseTraceJsonLinesOptions {
  runId: string;
  sessionId?: string;
  pageId?: string;
}

export const parseTraceJsonLines = (content: string, options: ParseTraceJsonLinesOptions): TraceStep[] => {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.map((line, index) => {
    let payload: unknown = {};
    try {
      payload = JSON.parse(line) as unknown;
    } catch {
      payload = {};
    }
    const stepOptions: ParseTraceStepOptions = {
      runId: options.runId,
      sequence: index + 1
    };
    if (options.sessionId) {
      stepOptions.sessionId = options.sessionId;
    }
    if (options.pageId) {
      stepOptions.pageId = options.pageId;
    }
    return parseTraceStep(payload, stepOptions);
  });
};
