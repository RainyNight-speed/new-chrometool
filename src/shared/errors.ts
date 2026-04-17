import { ErrorCodes, type ErrorCode } from './error-codes';
import { sanitizeErrorDetails } from './error-redaction';

export class AutomationError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown, cause?: unknown) {
    super(message);
    this.name = 'AutomationError';
    this.code = code;
    this.details = details === undefined ? undefined : sanitizeErrorDetails(details);
    if (cause) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

export const isAutomationError = (error: unknown): error is AutomationError => {
  return error instanceof AutomationError;
};

export const createTimeoutError = (message: string, details?: unknown) => {
  return new AutomationError(ErrorCodes.Timeout, message, details);
};
