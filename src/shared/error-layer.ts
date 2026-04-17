import { ErrorCodes, type ErrorCode } from './error-codes';
import { isAutomationError, type AutomationError } from './errors';

export type FailureLayer = 'locator' | 'readiness' | 'action' | 'wait' | 'recovery' | 'unknown';

const ERROR_LAYER_MAP: Record<ErrorCode, FailureLayer> = {
  [ErrorCodes.ElementNotFound]: 'locator',
  [ErrorCodes.ElementNotInteractable]: 'readiness',
  [ErrorCodes.ElementObscured]: 'readiness',
  [ErrorCodes.NavigationNotObserved]: 'wait',
  [ErrorCodes.RequestFailed]: 'action',
  [ErrorCodes.UiNotUpdated]: 'wait',
  [ErrorCodes.Timeout]: 'wait',
  [ErrorCodes.UnsupportedOperation]: 'action'
};

export const getFailureLayerByCode = (code: ErrorCode): FailureLayer => {
  return ERROR_LAYER_MAP[code] ?? 'unknown';
};

export const getFailureLayer = (error: AutomationError): FailureLayer => {
  return getFailureLayerByCode(error.code);
};

export const resolveFailureLayer = (error: unknown): FailureLayer => {
  if (!isAutomationError(error)) {
    return 'unknown';
  }
  return getFailureLayer(error);
};
