import type { PageSession } from '../cdp/page-session';
import type { TargetDescriptor } from '../locator/types';
import type { ReadinessOptions } from '../readiness/types';
import type { TraceRecorder } from '../trace/trace-recorder';
import type { NetworkObserver } from '../cdp/network-observer';
import {
  ensureReady,
  resolveTarget,
  type ActionContext,
  type ActionResult
} from './action-utils';
import type { RecoveryOptions } from '../recovery/types';
import { withRecovery } from '../recovery/with-recovery';

export interface SafeScrollIntoViewOptions {
  trace?: TraceRecorder | undefined;
  readiness?: ReadinessOptions | undefined;
  networkObserver?: NetworkObserver | undefined;
  recovery?: RecoveryOptions | undefined;
}

export const safeScrollIntoView = async (
  page: PageSession,
  target: TargetDescriptor,
  options: SafeScrollIntoViewOptions = {}
): Promise<ActionResult> => {
  return withRecovery(
    'safeScrollIntoView',
    async () => {
      const trace = options.trace;
      const step = trace ? trace.startStep('safeScrollIntoView', target.text || target.selector) : undefined;
      const context: ActionContext = { action: 'safeScrollIntoView', target };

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

        if (step && trace) {
          trace.endStep(step, 'success', {
            selector: match.element.selector,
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
