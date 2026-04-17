import type { PageSession } from '../cdp/page-session';
import { ErrorCodes } from '../shared/error-codes';
import { AutomationError } from '../shared/errors';
import type { TraceRecorder } from '../trace/trace-recorder';
import type { StateCondition, WaitForStateResult } from '../state/types';
import { waitForState } from '../state/wait-for-state';
import type { NetworkObserver } from '../cdp/network-observer';
import type { RecoveryOptions } from '../recovery/types';
import { withRecovery } from '../recovery/with-recovery';
import { type ActionContext, type ActionResult, createActionErrorDetails } from './action-utils';

export interface SafePressOptions {
  trace?: TraceRecorder | undefined;
  waitFor?: StateCondition | undefined;
  networkObserver?: NetworkObserver | undefined;
  recovery?: RecoveryOptions | undefined;
}

export const safePress = async (
  page: PageSession,
  key: string,
  options: SafePressOptions = {}
): Promise<ActionResult> => {
  return withRecovery(
    'safePress',
    async () => {
      const trace = options.trace;
      const step = trace ? trace.startStep('safePress', key) : undefined;
      const context: ActionContext = { action: 'safePress' };

      try {
        await page.press(key);

        let waitResult: WaitForStateResult | undefined;
        if (options.waitFor) {
          waitResult = await waitForState(page, options.waitFor, {
            networkObserver: options.networkObserver
          });
          if (!waitResult.ok) {
            throw new AutomationError(
              ErrorCodes.UiNotUpdated,
              'Post-press state not observed',
              createActionErrorDetails(context, {
                waitFor: options.waitFor,
                lastObservation: waitResult.lastObservation,
                details: {
                  key
                }
              })
            );
          }
        }

        const result: ActionResult = {
          action: context.action,
          details: {
            key
          }
        };
        if (options.waitFor) {
          result.waitFor = options.waitFor;
        }
        if (waitResult) {
          result.waitResult = waitResult;
        }

        if (step && trace) {
          trace.endStep(step, 'success');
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
      trace: options.trace,
      networkObserver: options.networkObserver,
      recovery: options.recovery
    }
  );
};
