import type { PageSession } from '../cdp/page-session';
import type { NetworkObserver } from '../cdp/network-observer';
import { capturePageSnapshot } from '../snapshot/capture-page-snapshot';
import { findElementInSnapshot } from '../locator/find-element';
import type { TargetDescriptor, LocatorMatch } from '../locator/types';
import { evaluateReadiness } from '../readiness/evaluate-readiness';
import type { ReadinessOptions, ReadyState } from '../readiness/types';
import { AutomationError } from '../shared/errors';
import { ErrorCodes } from '../shared/error-codes';
import type { StateCondition, WaitForStateResult } from '../state/types';
import type { RecoverySummary } from '../recovery/types';

export interface ActionResolveResult {
  match: LocatorMatch;
  matches: LocatorMatch[];
}

export interface ActionContext {
  action: string;
  target?: TargetDescriptor;
}

export interface ActionResult {
  action: string;
  target?: TargetDescriptor;
  selector?: string;
  match?: LocatorMatch;
  candidates?: LocatorMatch[];
  readiness?: ReadyState;
  waitFor?: StateCondition;
  waitResult?: WaitForStateResult;
  recovery?: RecoverySummary;
  details?: Record<string, unknown>;
}

export interface ActionErrorDetails {
  action: string;
  target?: TargetDescriptor;
  selector?: string;
  readiness?: ReadyState;
  waitFor?: StateCondition;
  lastObservation?: unknown;
  candidates?: LocatorMatch[];
  recovery?: RecoverySummary;
  details?: Record<string, unknown>;
}

export const createActionErrorDetails = (
  context: ActionContext,
  details: Omit<ActionErrorDetails, 'action' | 'target'> = {}
): ActionErrorDetails => ({
  action: context.action,
  ...(context.target ? { target: context.target } : {}),
  ...details
});

export interface BaseActionOptions {
  readiness?: ReadinessOptions | undefined;
  networkObserver?: NetworkObserver | undefined;
}

export const resolveTarget = async (
  page: PageSession,
  target: TargetDescriptor,
  context: ActionContext
): Promise<ActionResolveResult> => {
  const snapshot = await capturePageSnapshot(page);
  const matches = findElementInSnapshot(snapshot.interactiveElements, target);
  const match = matches[0];
  if (!match) {
    throw new AutomationError(
      ErrorCodes.ElementNotFound,
      'No element matched target',
      createActionErrorDetails(context, {
        candidates: matches
      })
    );
  }
  return { match, matches };
};

export const ensureReady = async (
  page: PageSession,
  selector: string,
  options: BaseActionOptions = {},
  context: ActionContext
): Promise<ReadyState> => {
  const pendingRequests = options.networkObserver?.getPending().length ?? 0;
  const readiness = await evaluateReadiness(page, selector, {
    includeNetworkCheck: Boolean(options.networkObserver),
    pendingRequests,
    ...options.readiness
  });
  if (!readiness.ready) {
    const code = readiness.reasons.includes('obscured')
      ? ErrorCodes.ElementObscured
      : ErrorCodes.ElementNotInteractable;
    throw new AutomationError(
      code,
      'Element not ready for action',
      createActionErrorDetails(context, {
        selector,
        readiness
      })
    );
  }
  return readiness;
};
