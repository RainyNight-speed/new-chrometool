export const ErrorCodes = {
  ElementNotFound: 'ELEMENT_NOT_FOUND',
  ElementNotInteractable: 'ELEMENT_NOT_INTERACTABLE',
  ElementObscured: 'ELEMENT_OBSCURED',
  NavigationNotObserved: 'NAVIGATION_NOT_OBSERVED',
  RequestFailed: 'REQUEST_FAILED',
  UiNotUpdated: 'UI_NOT_UPDATED',
  Timeout: 'TIMEOUT',
  UnsupportedOperation: 'UNSUPPORTED_OPERATION'
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
