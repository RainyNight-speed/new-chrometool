import type { AutomationError } from '../shared/errors';
import { sanitizeErrorDetails } from '../shared/error-redaction';
import type { RecoverySummary, RecoveryTelemetry } from './types';

export const createRecoveryTelemetry = (action: string): RecoveryTelemetry => ({
  action,
  attempts: [],
  totalWaitMs: 0,
  recovered: false,
  strategiesUsed: []
});

export const addRecoveryStrategy = (telemetry: RecoveryTelemetry, strategyId?: string): void => {
  if (!strategyId) {
    return;
  }
  if (!telemetry.strategiesUsed.includes(strategyId)) {
    telemetry.strategiesUsed.push(strategyId);
  }
};

export const toRecoverySummary = (telemetry: RecoveryTelemetry): RecoverySummary => {
  const last = telemetry.attempts[telemetry.attempts.length - 1];
  const summary: RecoverySummary = {
    action: telemetry.action,
    attempts: telemetry.attempts.length,
    recovered: telemetry.recovered,
    totalWaitMs: telemetry.totalWaitMs,
    strategiesUsed: [...telemetry.strategiesUsed],
    history: [...telemetry.attempts]
  };
  if (last) {
    summary.lastErrorCode = last.code;
    if (last.layer) {
      summary.lastLayer = last.layer;
    }
  }
  return summary;
};

export const attachRecoverySummaryToError = (error: AutomationError, summary: RecoverySummary): void => {
  if (!error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
    (error as unknown as { details?: unknown }).details = sanitizeErrorDetails({ recovery: summary });
    return;
  }
  const details = error.details as Record<string, unknown>;
  (error as unknown as { details?: unknown }).details = {
    ...sanitizeErrorDetails(details),
    recovery: summary
  };
};
