import { ErrorCodes } from '../shared/error-codes';
import type { TargetDescriptor } from '../locator/types';
import type { RecoveryOptions } from '../recovery/types';
import type { SearchProfile } from './types';
import { assertValidSearchProfile } from './search-profile-validator';

export type SearchTemplateId = 'cn-complex-dom' | 'cn-antibot-safe' | 'cn-component-combobox';

export interface SearchTemplateBundle {
  id: SearchTemplateId;
  description: string;
  profile: SearchProfile;
  recovery: RecoveryOptions;
}

export interface SearchTemplateOverrides {
  profile?: Partial<SearchProfile>;
  recovery?: RecoveryOptions;
}

const COMMON_OPEN_SEARCH_TARGETS: TargetDescriptor[] = [
  { text: '搜索', role: 'button' },
  { text: 'Search', role: 'button' },
  { label: '搜索', role: 'button' },
  { label: 'Search', role: 'button' }
];

const COMMON_INPUT_TARGETS: TargetDescriptor[] = [
  { placeholder: '搜索' },
  { placeholder: '搜索...' },
  { placeholder: 'Search' },
  { placeholder: 'Search...' },
  { label: '搜索' },
  { label: 'Search' },
  { role: 'searchbox' },
  { role: 'textbox' }
];

const COMMON_SUBMIT_TARGETS: TargetDescriptor[] = [
  { text: '搜索', role: 'button' },
  { text: 'Search', role: 'button' },
  { selector: 'button[type="submit"]' }
];

const buildDefaultRecovery = (): RecoveryOptions => ({
  maxRetries: 2,
  baseDelayMs: 220,
  backoffFactor: 1.3,
  jitterMs: 120,
  strategies: [
    {
      id: 'wait-layer-strategy',
      match: { layers: ['wait'] },
      maxRetries: 3,
      baseDelayMs: 320,
      backoffFactor: 1.4
    },
    {
      id: 'locator-layer-strategy',
      match: { layers: ['locator'], codes: [ErrorCodes.ElementNotFound, ErrorCodes.ElementNotInteractable] },
      maxRetries: 2,
      baseDelayMs: 260
    }
  ]
});

const buildCnComplexDomProfile = (): SearchProfile => ({
  openSearch: COMMON_OPEN_SEARCH_TARGETS,
  openSearchKeys: ['Enter'],
  openSearchKeysGlobal: ['/', 'Control+K'],
  openSearchKeysGlobalEnabled: true,
  openSearchTimeoutMs: 12000,
  inputTargets: COMMON_INPUT_TARGETS,
  submitTargets: COMMON_SUBMIT_TARGETS,
  submitMode: 'auto',
  successTimeoutMs: 12000,
  successIntervalMs: 150
});

const buildCnAntiBotSafeProfile = (): SearchProfile => ({
  openSearch: COMMON_OPEN_SEARCH_TARGETS,
  openSearchKeys: ['Enter'],
  openSearchKeysGlobal: ['/'],
  openSearchKeysGlobalEnabled: true,
  openSearchTimeoutMs: 8000,
  inputTargets: COMMON_INPUT_TARGETS,
  submitMode: 'pressEnter',
  successTimeoutMs: 10000,
  successIntervalMs: 180
});

const buildCnComponentComboboxProfile = (): SearchProfile => ({
  openSearch: COMMON_OPEN_SEARCH_TARGETS,
  openSearchKeys: ['Enter'],
  openSearchKeysGlobal: ['/'],
  openSearchKeysGlobalEnabled: true,
  openSearchTimeoutMs: 10000,
  inputTargets: COMMON_INPUT_TARGETS,
  inputComboboxTargets: [
    { role: 'combobox' },
    { selector: '[role="combobox"]' }
  ],
  inputOptionTargets: [
    { text: '{query}', role: 'option' },
    { text: '{query}' }
  ],
  inputOptionPanelSelectors: [
    '[role="listbox"]',
    '.el-select-dropdown',
    '.ant-select-dropdown'
  ],
  submitMode: 'pressEnter',
  successTimeoutMs: 12000,
  successIntervalMs: 150
});

const mergeProfile = (base: SearchProfile, overrides?: Partial<SearchProfile>): SearchProfile => {
  if (!overrides) {
    return base;
  }
  const merged: SearchProfile = { ...base, ...overrides };
  if (overrides.openSearch !== undefined) merged.openSearch = overrides.openSearch;
  if (overrides.inputTargets !== undefined) merged.inputTargets = overrides.inputTargets;
  if (overrides.inputComboboxTargets !== undefined) merged.inputComboboxTargets = overrides.inputComboboxTargets;
  if (overrides.inputOptionTargets !== undefined) merged.inputOptionTargets = overrides.inputOptionTargets;
  if (overrides.inputOptionPanelSelectors !== undefined) merged.inputOptionPanelSelectors = overrides.inputOptionPanelSelectors;
  if (overrides.submitTargets !== undefined) merged.submitTargets = overrides.submitTargets;
  if (overrides.openSearchKeys !== undefined) merged.openSearchKeys = overrides.openSearchKeys;
  if (overrides.openSearchKeysGlobal !== undefined) merged.openSearchKeysGlobal = overrides.openSearchKeysGlobal;
  return merged;
};

const mergeRecovery = (base: RecoveryOptions, overrides?: RecoveryOptions): RecoveryOptions => {
  if (!overrides) {
    return base;
  }
  const merged: RecoveryOptions = { ...base, ...overrides };
  if (overrides.strategies !== undefined) {
    merged.strategies = overrides.strategies;
  }
  return merged;
};

export const createSearchTemplate = (
  id: SearchTemplateId,
  overrides: SearchTemplateOverrides = {}
): SearchTemplateBundle => {
  const baseRecovery = buildDefaultRecovery();
  let description = '';
  let profileBase: SearchProfile;

  if (id === 'cn-antibot-safe') {
    description = 'CN anti-bot safe template: prefer keyboard submit and reduce click-only failure.';
    profileBase = buildCnAntiBotSafeProfile();
  } else if (id === 'cn-component-combobox') {
    description = 'CN component-combobox template: open combobox and pick panel option with fallback.';
    profileBase = buildCnComponentComboboxProfile();
  } else {
    description = 'CN complex-DOM template: robust search flow for Shadow DOM / iframe pages.';
    profileBase = buildCnComplexDomProfile();
  }

  const profile = mergeProfile(profileBase, overrides.profile);
  const recovery = mergeRecovery(baseRecovery, overrides.recovery);
  assertValidSearchProfile(profile);

  return {
    id,
    description,
    profile,
    recovery
  };
};
