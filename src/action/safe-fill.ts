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

export interface SafeFillOptions {
  trace?: TraceRecorder | undefined;
  waitFor?: StateCondition | undefined;
  readiness?: ReadinessOptions | undefined;
  networkObserver?: NetworkObserver | undefined;
  clear?: boolean | undefined;
  recovery?: RecoveryOptions | undefined;
}

export const safeFill = async (
  page: PageSession,
  target: TargetDescriptor,
  value: string,
  options: SafeFillOptions = {}
): Promise<ActionResult> => {
  return withRecovery(
    'safeFill',
    async () => {
      const trace = options.trace;
      const step = trace ? trace.startStep('safeFill', target.text || target.selector) : undefined;
      const context: ActionContext = { action: 'safeFill', target };

      try {
        const { match, matches } = await resolveTarget(page, target, context);

        // Scroll before readiness so off-screen inputs are not rejected prematurely.
        await page.scrollIntoView(match.element.selector);

        const readiness = await ensureReady(
          page,
          match.element.selector,
          {
            readiness: {
              allowObscured: true,
              ...(options.readiness ?? {})
            },
            networkObserver: options.networkObserver
          },
          context
        );

        const debugCandidates = trace?.isDebug() ? matches : undefined;
        const shouldClear = options.clear ?? true;

        await page.focus(match.element.selector);
        if (shouldClear) {
          await page.setValue(match.element.selector, '');
        }
        await page.setValue(match.element.selector, value);

        let waitResult: WaitForStateResult | undefined;
        if (options.waitFor) {
          waitResult = await waitForState(page, options.waitFor, {
            networkObserver: options.networkObserver
          });
          if (!waitResult.ok) {
            const errorDetails = createActionErrorDetails(context, {
              selector: match.element.selector,
              waitFor: options.waitFor,
              lastObservation: waitResult.lastObservation,
              details: {
                valueLength: value.length,
                cleared: shouldClear
              }
            });
            if (debugCandidates) {
              errorDetails.candidates = debugCandidates;
            }
            throw new AutomationError(
              ErrorCodes.UiNotUpdated,
              'Post-fill state not observed',
              errorDetails
            );
          }
        }

        const result: ActionResult = {
          action: context.action,
          target,
          selector: match.element.selector,
          match,
          readiness,
          details: {
            valueLength: value.length,
            cleared: shouldClear
          }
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
            valueLength: value.length,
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
