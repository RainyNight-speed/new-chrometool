import { describe, expect, it } from 'vitest';
import { validateSearchProfileInput } from '../../src/flows/search-profile-validator';

describe('validateSearchProfileInput', () => {
  it('accepts valid profile input', () => {
    const issues = validateSearchProfileInput({
      inputTargets: [{ selector: '#search-input' }],
      inputComboboxTargets: [{ role: 'combobox' }],
      inputOptionTargets: [{ text: '{query}', role: 'option' }],
      inputOptionPanelSelectors: ['[role="listbox"]'],
      submitTargets: [{ selector: 'button[type="submit"]' }],
      submitMode: 'click',
      openSearchTimeoutMs: 4000
    });

    expect(issues).toEqual([]);
  });

  it('rejects invalid root shape and unknown keys', () => {
    expect(validateSearchProfileInput(null)).toEqual([{ field: 'root', message: 'should be an object' }]);

    const issues = validateSearchProfileInput({
      inputTargets: [{ selector: '#search-input' }],
      unknownField: true
    });

    expect(issues.some((item) => item.field === 'unknownField' && item.message === 'is not allowed')).toBe(true);
  });

  it('rejects invalid target descriptors and primitive fields', () => {
    const issues = validateSearchProfileInput({
      inputTargets: [{ selector: '' }, { role: 'textbox', bad: 'x' }],
      inputOptionPanelSelectors: ['ok', ''],
      openSearchKeysGlobalEnabled: 'true',
      successTimeoutMs: 0
    });

    expect(issues.some((item) => item.field === 'inputTargets[0].selector')).toBe(true);
    expect(issues.some((item) => item.field === 'inputTargets[1].bad')).toBe(true);
    expect(issues.some((item) => item.field === 'inputOptionPanelSelectors')).toBe(true);
    expect(issues.some((item) => item.field === 'openSearchKeysGlobalEnabled')).toBe(true);
    expect(issues.some((item) => item.field === 'successTimeoutMs')).toBe(true);
  });

  it('includes semantic issues after structural validation passes', () => {
    const issues = validateSearchProfileInput({
      directNavigateOnly: true,
      submitMode: 'click',
      submitTargets: []
    });

    expect(issues.some((item) => item.field === 'searchUrlTemplate')).toBe(true);
    expect(issues.some((item) => item.field === 'directNavigatePreferred')).toBe(true);
    expect(issues.some((item) => item.field === 'submitTargets')).toBe(true);
  });
});
