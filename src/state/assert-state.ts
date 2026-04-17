import { ErrorCodes } from '../shared/error-codes';
import { AutomationError } from '../shared/errors';
import type { PageSession } from '../cdp/page-session';
import type { StateCondition, WaitForStateOptions } from './types';
import { waitForState } from './wait-for-state';

export const assertState = async (
  page: PageSession,
  condition: StateCondition,
  options: WaitForStateOptions = {}
): Promise<void> => {
  const result = await waitForState(page, condition, options);
  if (!result.ok) {
    throw new AutomationError(ErrorCodes.Timeout, 'State condition not satisfied within timeout', {
      condition,
      elapsedMs: result.elapsedMs,
      lastObservation: result.lastObservation
    });
  }
};
