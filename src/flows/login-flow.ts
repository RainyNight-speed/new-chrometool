import type { PageSession } from '../cdp/page-session';
import { safeFill } from '../action/safe-fill';
import { safeClick } from '../action/safe-click';
import { assertState } from '../state/assert-state';
import type { LoginFlowInput } from './types';

export const runLoginFlow = async (page: PageSession, input: LoginFlowInput): Promise<void> => {
  const step = input.trace?.startStep('flow:login');
  try {
    await safeFill(page, input.username.target, input.username.value, {
      trace: input.trace,
      readiness: input.readiness,
      recovery: input.recovery,
      networkObserver: input.networkObserver,
      clear: true
    });

    if (input.password) {
      await safeFill(page, input.password.target, input.password.value, {
        trace: input.trace,
        readiness: input.readiness,
        recovery: input.recovery,
        networkObserver: input.networkObserver,
        clear: true
      });
    }

    await safeClick(page, input.submit, {
      trace: input.trace,
      readiness: input.readiness,
      recovery: input.recovery,
      networkObserver: input.networkObserver
    });

    if (input.success) {
      await assertState(page, input.success, {
        networkObserver: input.networkObserver
      });
    }

    if (step && input.trace) {
      input.trace.endStep(step, 'success');
    }
  } catch (error) {
    if (step && input.trace) {
      input.trace.endStep(step, 'failed', {
        error: error instanceof Error ? error.message : error
      });
    }
    throw error;
  }
};
