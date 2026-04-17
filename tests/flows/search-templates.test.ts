import { describe, expect, it } from 'vitest';
import { validateSearchProfile } from '../../src/flows/search-profile-validator';
import { createSearchTemplate } from '../../src/flows/search-templates';

describe('search templates and profile validator', () => {
  it('creates cn-complex-dom template with valid profile', () => {
    const template = createSearchTemplate('cn-complex-dom');
    const issues = validateSearchProfile(template.profile);

    expect(template.profile.submitMode).toBe('auto');
    expect(template.profile.openSearchKeysGlobalEnabled).toBe(true);
    expect(template.recovery.strategies?.length).toBeGreaterThan(0);
    expect(issues).toEqual([]);
  });

  it('creates cn-antibot-safe template with enter-first submit mode', () => {
    const template = createSearchTemplate('cn-antibot-safe');

    expect(template.profile.submitMode).toBe('pressEnter');
    expect(template.profile.inputTargets?.length).toBeGreaterThan(0);
  });

  it('creates cn-component-combobox template with combobox profile keys', () => {
    const template = createSearchTemplate('cn-component-combobox');

    expect(template.profile.inputComboboxTargets?.length).toBeGreaterThan(0);
    expect(template.profile.inputOptionPanelSelectors?.length).toBeGreaterThan(0);
    expect(template.profile.inputOptionTargets?.[0]?.text).toBe('{query}');
    expect(validateSearchProfile(template.profile)).toEqual([]);
  });

  it('reports profile validation issues for invalid combinations', () => {
    const issues = validateSearchProfile({
      directNavigateOnly: true,
      openSearchKeysGlobalEnabled: true,
      submitMode: 'click',
      submitTargets: [],
      openSearchTimeoutMs: 0
    });

    expect(issues.some((item) => item.field === 'searchUrlTemplate')).toBe(true);
    expect(issues.some((item) => item.field === 'openSearchKeysGlobal')).toBe(true);
    expect(issues.some((item) => item.field === 'submitTargets')).toBe(true);
    expect(issues.some((item) => item.field === 'openSearchTimeoutMs')).toBe(true);
  });
});
