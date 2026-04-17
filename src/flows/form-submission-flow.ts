import type { PageSession } from '../cdp/page-session';
import { safeFill } from '../action/safe-fill';
import { safeSelect } from '../action/safe-select';
import { safeUpload } from '../action/safe-upload';
import { safeClick } from '../action/safe-click';
import { assertState } from '../state/assert-state';
import type { FormSubmissionInput } from './types';

export const runFormSubmission = async (page: PageSession, input: FormSubmissionInput): Promise<void> => {
  const step = input.trace?.startStep('flow:formSubmission');
  try {
    for (const field of input.fields) {
      if (field.kind === 'fill') {
        await safeFill(page, field.target, field.value, {
          trace: input.trace,
          readiness: input.readiness,
          recovery: input.recovery,
          networkObserver: input.networkObserver,
          clear: field.clear ?? true
        });
      } else if (field.kind === 'select') {
        await safeSelect(page, field.target, field.value, {
          trace: input.trace,
          readiness: input.readiness,
          recovery: input.recovery,
          networkObserver: input.networkObserver,
          optionPanelSelectors: field.optionPanelSelectors
        });
      } else if (field.kind === 'upload') {
        await safeUpload(page, field.target, field.files, {
          trace: input.trace,
          readiness: input.readiness,
          recovery: input.recovery,
          networkObserver: input.networkObserver
        });
      }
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
