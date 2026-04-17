export type TraceStatus = 'pending' | 'success' | 'failed';
export type TraceLayer = 'locator' | 'readiness' | 'action' | 'wait' | 'recovery' | 'unknown';
export type TraceLevel = 'minimal' | 'debug';

export interface TraceIdentity {
  sessionId: string;
  pageId: string;
}

export interface TraceStepMeta {
  layer?: TraceLayer;
  sessionId?: string;
  pageId?: string;
  actionId?: string;
  attempt?: number;
  maxAttempts?: number;
}

export interface TraceStep {
  traceVersion: string;
  schema: string;
  runId: string;
  stepId: string;
  name: string;
  layer: TraceLayer;
  target?: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  status: TraceStatus;
  sessionId?: string;
  pageId?: string;
  actionId?: string;
  attempt?: number;
  maxAttempts?: number;
  details?: Record<string, unknown>;
}

export interface TraceOptions {
  enabled?: boolean;
  outputDir?: string;
  runId?: string;
  sessionId?: string;
  pageId?: string;
  traceLevel?: TraceLevel;
  debug?: boolean;
}
