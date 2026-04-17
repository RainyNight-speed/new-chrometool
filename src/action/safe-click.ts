import type { PageSession } from '../cdp/page-session';
import type { TargetDescriptor } from '../locator/types';
import type { ReadinessOptions } from '../readiness/types';
import { ErrorCodes } from '../shared/error-codes';
import { AutomationError } from '../shared/errors';
import type { TraceRecorder } from '../trace/trace-recorder';
import type { StateCondition, WaitForStateResult } from '../state/types';
import { waitForState } from '../state/wait-for-state';
import type { NetworkObserver } from '../cdp/network-observer';
import {
  ensureReady,
  resolveTarget,
  type ActionContext,
  type ActionResult,
  createActionErrorDetails
} from './action-utils';
import type { RecoveryOptions } from '../recovery/types';
import { withRecovery } from '../recovery/with-recovery';

export interface SafeClickOptions {
  trace?: TraceRecorder | undefined;
  waitFor?: StateCondition | undefined;
  readiness?: ReadinessOptions | undefined;
  networkObserver?: NetworkObserver | undefined;
  recovery?: RecoveryOptions | undefined;
}

export const safeClick = async (
  page: PageSession,
  target: TargetDescriptor,
  options: SafeClickOptions = {}
): Promise<ActionResult> => {
  return withRecovery(
    'safeClick',
    async () => {
      const trace = options.trace;
      const step = trace ? trace.startStep('safeClick', target.text || target.selector) : undefined;
      const context: ActionContext = { action: 'safeClick', target };

      try {
        const { match, matches } = await resolveTarget(page, target, context);
        const readiness = await ensureReady(
          page,
          match.element.selector,
          {
            readiness: options.readiness,
            networkObserver: options.networkObserver
          },
          context
        );

        const debugCandidates = trace?.isDebug() ? matches : undefined;

        await page.scrollIntoView(match.element.selector);
        await page.click(match.element.selector);

        let waitResult: WaitForStateResult | undefined;
        if (options.waitFor) {
          waitResult = await waitForState(page, options.waitFor, {
            networkObserver: options.networkObserver
          });
          if (!waitResult.ok) {
            const errorDetails = createActionErrorDetails(context, {
              selector: match.element.selector,
              waitFor: options.waitFor,
              lastObservation: waitResult.lastObservation
            });
            if (debugCandidates) {
              errorDetails.candidates = debugCandidates;
            }
            throw new AutomationError(
              ErrorCodes.UiNotUpdated,
              'Post-click state not observed',
              errorDetails
            );
          }
        }

        const result: ActionResult = {
          action: context.action,
          target,
          selector: match.element.selector,
          match,
          readiness
        };
        if (debugCandidates) {
          result.candidates = debugCandidates;
        }
        if (options.waitFor) {
          result.waitFor = options.waitFor;
        }
        if (waitResult) {
          result.waitResult = waitResult;
        }

        if (step && trace) {
          trace.endStep(step, 'success', {
            selector: match.element.selector,
            score: match.score,
            reasons: match.reasons,
            candidates: debugCandidates
          });
        }

        return result;
      } catch (error) {
        if (step && trace) {
          trace.endStep(step, 'failed', {
            error: error instanceof Error ? { name: error.name, message: error.message } : error
          });
        }
        throw error;
      }
    },
    {
      page,
      target,
      trace: options.trace,
      networkObserver: options.networkObserver,
      recovery: options.recovery
    }
  );
};
