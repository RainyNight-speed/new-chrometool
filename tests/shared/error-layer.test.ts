import { describe, expect, it } from 'vitest';
import { ErrorCodes } from '../../src/shared/error-codes';
import { AutomationError } from '../../src/shared/errors';
import { getFailureLayerByCode, resolveFailureLayer } from '../../src/shared/error-layer';

describe('error layer mapping', () => {
  it('maps error codes to stable failure layers', () => {
    expect(getFailureLayerByCode(ErrorCodes.ElementNotFound)).toBe('locator');
    expect(getFailureLayerByCode(ErrorCodes.ElementNotInteractable)).toBe('readiness');
    expect(getFailureLayerByCode(ErrorCodes.UiNotUpdated)).toBe('wait');
    expect(getFailureLayerByCode(ErrorCodes.RequestFailed)).toBe('action');
  });

  it('resolves layer from automation error instance', () => {
    const error = new AutomationError(
      ErrorCodes.ElementObscured,
      'element is obscured'
    );
    expect(resolveFailureLayer(error)).toBe('readiness');
  });

  it('falls back to unknown for non-automation errors', () => {
    expect(resolveFailureLayer(new Error('boom'))).toBe('unknown');
    expect(resolveFailureLayer('boom')).toBe('unknown');
  });
});
