import type { ErrorCode } from '../shared/error-codes';
import type { FailureLayer } from '../shared/error-layer';
import type { AutomationError } from '../shared/errors';

export interface RecoveryAttempt {
  code: ErrorCode;
  layer?: FailureLayer;
  attempt: number;
  action: string;
  strategyId?: string;
  waitMs?: number;
}

export interface RecoverySummary {
  action: string;
  attempts: number;
  recovered: boolean;
  totalWaitMs: number;
  lastErrorCode?: ErrorCode;
  lastLayer?: FailureLayer;
  strategiesUsed: string[];
  history: RecoveryAttempt[];
}

export interface RecoveryTelemetry {
  action: string;
  attempts: RecoveryAttempt[];
  totalWaitMs: number;
  recovered: boolean;
  strategiesUsed: string[];
}

export interface RecoveryStrategyMatch {
  codes?: ErrorCode[];
  layers?: FailureLayer[];
  actions?: string[];
}

export interface RecoveryStrategyContext {
  error: AutomationError;
  layer: FailureLayer;
  action: string;
  attempt: number;
  maxRetries: number;
  plannedDelayMs: number;
  wait: (ms: number) => Promise<void>;
}

export interface RecoveryStrategy {
  id: string;
  enabled?: boolean;
  match?: RecoveryStrategyMatch;
  maxRetries?: number;
  baseDelayMs?: number;
  backoffFactor?: number;
  jitterMs?: number;
  extraDelayMs?: number;
  run?: (context: RecoveryStrategyContext) => Promise<void>;
}

export interface RecoveryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  backoffFactor?: number;
  jitterMs?: number;
  denyList?: RecoveryStrategyMatch[];
  allowList?: RecoveryStrategyMatch[];
  strategies?: RecoveryStrategy[];
}
