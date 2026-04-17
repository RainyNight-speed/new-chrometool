import type { PageSession } from '../cdp/page-session';
import type { TargetDescriptor } from '../locator/types';
import type { TraceRecorder } from '../trace/trace-recorder';
import type { NetworkObserver } from '../cdp/network-observer';
import { ErrorCodes, type ErrorCode } from '../shared/error-codes';
import { AutomationError, isAutomationError } from '../shared/errors';
import { getFailureLayer, type FailureLayer } from '../shared/error-layer';
import type { RecoveryOptions, RecoveryStrategyMatch } from './types';
import type { RecoveryStrategy } from './types';
import { listRecoveryStrategies } from './strategy-registry';
import {
  addRecoveryStrategy,
  attachRecoverySummaryToError,
  createRecoveryTelemetry,
  toRecoverySummary
} from './telemetry';

export interface RecoveryContext {
  page: PageSession;
  target?: TargetDescriptor | undefined;
  trace?: TraceRecorder | undefined;
  networkObserver?: NetworkObserver | undefined;
  recovery?: RecoveryOptions | undefined;
}

const delay = (ms: number): Promise<void> => new Promise<void>((resolve) => setTimeout(() => resolve(), ms));

const recoverableCodes = new Set<ErrorCode>([
  ErrorCodes.ElementNotFound,
  ErrorCodes.ElementNotInteractable,
  ErrorCodes.ElementObscured,
  ErrorCodes.NavigationNotObserved,
  ErrorCodes.RequestFailed,
  ErrorCodes.UiNotUpdated,
  ErrorCodes.Timeout
]);

interface ResolvedRecoveryStrategy {
  strategy?: RecoveryStrategy | undefined;
  maxRetries: number;
}

const matchesRecoveryMatch = (
  match: RecoveryStrategyMatch | undefined,
  error: AutomationError,
  layer: FailureLayer,
  actionName: string
): boolean => {
  if (!match) {
    return true;
  }
  if (match.codes && !match.codes.includes(error.code)) {
    return false;
  }
  if (match.layers && !match.layers.includes(layer)) {
    return false;
  }
  if (match.actions && !match.actions.includes(actionName)) {
    return false;
  }
  return true;
};

const matchesStrategy = (strategy: RecoveryStrategy, error: AutomationError, layer: FailureLayer, actionName: string): boolean => {
  if (strategy.enabled === false) {
    return false;
  }
  return matchesRecoveryMatch(strategy.match, error, layer, actionName);
};

const hasMatchInList = (
  list: RecoveryStrategyMatch[] | undefined,
  error: AutomationError,
  layer: FailureLayer,
  actionName: string
): boolean => {
  if (!list || list.length === 0) {
    return false;
  }
  return list.some((item) => matchesRecoveryMatch(item, error, layer, actionName));
};

const resolveStrategy = (error: AutomationError, layer: FailureLayer, actionName: string, context: RecoveryContext): ResolvedRecoveryStrategy => {
  const optionStrategies = context.recovery?.strategies ?? [];
  const globalStrategies = listRecoveryStrategies();
  const merged = [...optionStrategies, ...globalStrategies];
  const matched = merged.find((item) => matchesStrategy(item, error, layer, actionName));
  const maxRetries = matched?.maxRetries ?? context.recovery?.maxRetries ?? 2;
  const result: ResolvedRecoveryStrategy = { maxRetries };
  if (matched) {
    result.strategy = matched;
  }
  return result;
};

const getDefaultExtraDelay = (code: ErrorCode): number => {
  if (code === ErrorCodes.ElementNotFound) {
    return 150;
  }
  if (code === ErrorCodes.RequestFailed || code === ErrorCodes.UiNotUpdated) {
    return 250;
  }
  if (code === ErrorCodes.Timeout) {
    return 200;
  }
  return 0;
};

const canRecoverByPolicy = (
  error: AutomationError,
  layer: FailureLayer,
  actionName: string,
  options: RecoveryOptions | undefined
): boolean => {
  if (hasMatchInList(options?.denyList, error, layer, actionName)) {
    return false;
  }
  const allowList = options?.allowList;
  if (allowList && allowList.length > 0) {
    return hasMatchInList(allowList, error, layer, actionName);
  }
  return true;
};

const applyRecovery = async (
  error: AutomationError,
  layer: FailureLayer,
  actionName: string,
  context: RecoveryContext,
  attempt: number,
  maxRetries: number,
  strategy?: RecoveryStrategy
): Promise<{ waitMs: number; strategyId?: string }> => {
  const baseDelayMs = strategy?.baseDelayMs ?? context.recovery?.baseDelayMs ?? 200;
  const backoffFactor = strategy?.backoffFactor ?? context.recovery?.backoffFactor ?? 1;
  const jitterMs = strategy?.jitterMs ?? context.recovery?.jitterMs ?? Math.min(200, baseDelayMs);
  const extraDelayMs = strategy?.extraDelayMs ?? getDefaultExtraDelay(error.code);
  const exponentialBase = Math.max(1, backoffFactor);
  const baseDelayWithBackoff = Math.round(baseDelayMs * Math.pow(exponentialBase, attempt));
  const jitter = Math.floor(Math.random() * Math.max(0, jitterMs));
  const waitMs = baseDelayWithBackoff + extraDelayMs + jitter;

  if (strategy?.run) {
    await strategy.run({
      error,
      layer,
      action: actionName,
      attempt: attempt + 1,
      maxRetries,
      plannedDelayMs: waitMs,
      wait: delay
    });
  } else {
    await delay(waitMs);
  }

  if (strategy?.id) {
    return { waitMs, strategyId: strategy.id };
  }
  return { waitMs };
};

export const withRecovery = async <T>(
  actionName: string,
  action: () => Promise<T>,
  context: RecoveryContext
): Promise<T> => {
  const telemetry = createRecoveryTelemetry(actionName);
  let attempt = 0;

  while (true) {
    try {
      const result = await action();
      if (telemetry.attempts.length > 0) {
        telemetry.recovered = true;
        const summary = toRecoverySummary(telemetry);
        if (result && typeof result === 'object') {
          (result as { recovery?: unknown }).recovery = summary;
        }
      }
      return result;
    } catch (error) {
      if (!isAutomationError(error)) {
        throw error;
      }

      const layer = getFailureLayer(error);
      const resolved = resolveStrategy(error, layer, actionName, context);
      const activeMaxRetries = resolved.maxRetries;
      const policyAllowed = canRecoverByPolicy(error, layer, actionName, context.recovery);
      const isRecoverable = policyAllowed && (recoverableCodes.has(error.code) || Boolean(resolved.strategy));
      if (!isRecoverable || attempt >= activeMaxRetries) {
        if (telemetry.attempts.length > 0) {
          const summary = toRecoverySummary(telemetry);
          attachRecoverySummaryToError(error, summary);
        }
        throw error;
      }

      const step = context.trace?.startStep('recovery', actionName, {
        code: error.code,
        layer,
        strategyId: resolved.strategy?.id,
        attempt: attempt + 1
      }, {
        layer: 'recovery',
        attempt: attempt + 1,
        maxAttempts: activeMaxRetries + 1
      });
      try {
        const result = await applyRecovery(
          error,
          layer,
          actionName,
          context,
          attempt,
          activeMaxRetries,
          resolved.strategy
        );
        telemetry.totalWaitMs += result.waitMs;
        const attemptRecord = {
          action: actionName,
          attempt: attempt + 1,
          code: error.code,
          layer,
          waitMs: result.waitMs
        } as const;
        telemetry.attempts.push(result.strategyId
          ? { ...attemptRecord, strategyId: result.strategyId }
          : attemptRecord);
        addRecoveryStrategy(telemetry, result.strategyId);
        if (step && context.trace) {
          context.trace.endStep(step, 'success', {
            layer,
            strategyId: result.strategyId,
            waitMs: result.waitMs
          });
        }
      } catch (recoveryError) {
        if (step && context.trace) {
          context.trace.endStep(step, 'failed', {
            layer,
            strategyId: resolved.strategy?.id,
            error: recoveryError instanceof Error
              ? { name: recoveryError.name, message: recoveryError.message }
              : recoveryError
          });
        }
        telemetry.recovered = false;
        throw recoveryError;
      }
      attempt += 1;
    }
  }
};
