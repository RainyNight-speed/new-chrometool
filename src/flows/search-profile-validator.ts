import type { SearchProfile } from './types';
import type { TargetDescriptor } from '../locator/types';

export interface SearchProfileValidationIssue {
  field: string;
  message: string;
}

const PROFILE_KEYS = new Set([
  'openSearch',
  'openSearchKeys',
  'openSearchKeysGlobal',
  'openSearchKeysGlobalEnabled',
  'openSearchTimeoutMs',
  'searchUrlTemplate',
  'directNavigatePreferred',
  'directNavigateOnly',
  'directNavigateOnMissingInput',
  'inputTargets',
  'inputComboboxTargets',
  'inputOptionTargets',
  'inputOptionPanelSelectors',
  'submitTargets',
  'submitMode',
  'success',
  'successTimeoutMs',
  'successIntervalMs'
]);
const TARGET_KEYS = new Set(['text', 'role', 'label', 'placeholder', 'contextText', 'selector', 'type']);

const hasTargets = (value?: SearchProfile['inputTargets']): boolean => {
  return Array.isArray(value) && value.length > 0;
};

const hasNonEmptyList = (value?: string[]): boolean => {
  return Array.isArray(value) && value.some((item) => item.trim().length > 0);
};

const isPositiveNumber = (value: unknown): value is number => {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return !!value && typeof value === 'object' && !Array.isArray(value);
};

const validateStringList = (value: unknown, field: string, issues: SearchProfileValidationIssue[]) => {
  if (!Array.isArray(value)) {
    issues.push({ field, message: 'should be a string array' });
    return;
  }
  const hasInvalid = value.some((item) => typeof item !== 'string' || item.trim().length === 0);
  if (hasInvalid) {
    issues.push({ field, message: 'should only include non-empty strings' });
  }
};

const validateTargetDescriptor = (value: unknown, field: string, issues: SearchProfileValidationIssue[]) => {
  if (!isRecord(value)) {
    issues.push({ field, message: 'should be an object target descriptor' });
    return;
  }
  for (const key of Object.keys(value)) {
    if (!TARGET_KEYS.has(key)) {
      issues.push({ field: `${field}.${key}`, message: 'is not allowed' });
    }
  }
  for (const [key, raw] of Object.entries(value)) {
    if (!TARGET_KEYS.has(key)) {
      continue;
    }
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      issues.push({ field: `${field}.${key}`, message: 'should be a non-empty string' });
    }
  }
};

const validateTargetList = (value: unknown, field: string, issues: SearchProfileValidationIssue[]) => {
  if (!Array.isArray(value)) {
    issues.push({ field, message: 'should be an array of target descriptors' });
    return;
  }
  value.forEach((item, index) => {
    validateTargetDescriptor(item, `${field}[${index}]`, issues);
  });
};

const mergeIssues = (
  origin: SearchProfileValidationIssue[],
  next: SearchProfileValidationIssue[]
): SearchProfileValidationIssue[] => {
  if (next.length === 0) {
    return origin;
  }
  origin.push(...next);
  return origin;
};

export const validateSearchProfileInput = (value: unknown): SearchProfileValidationIssue[] => {
  const issues: SearchProfileValidationIssue[] = [];
  if (!isRecord(value)) {
    return [{ field: 'root', message: 'should be an object' }];
  }
  for (const key of Object.keys(value)) {
    if (!PROFILE_KEYS.has(key)) {
      issues.push({ field: key, message: 'is not allowed' });
    }
  }

  if (value.openSearch !== undefined) {
    if (Array.isArray(value.openSearch)) {
      value.openSearch.forEach((item, index) => {
        validateTargetDescriptor(item, `openSearch[${index}]`, issues);
      });
    } else {
      validateTargetDescriptor(value.openSearch, 'openSearch', issues);
    }
  }
  if (value.inputTargets !== undefined) {
    validateTargetList(value.inputTargets, 'inputTargets', issues);
  }
  if (value.inputComboboxTargets !== undefined) {
    validateTargetList(value.inputComboboxTargets, 'inputComboboxTargets', issues);
  }
  if (value.inputOptionTargets !== undefined) {
    validateTargetList(value.inputOptionTargets, 'inputOptionTargets', issues);
  }
  if (value.inputOptionPanelSelectors !== undefined) {
    validateStringList(value.inputOptionPanelSelectors, 'inputOptionPanelSelectors', issues);
  }
  if (value.submitTargets !== undefined) {
    validateTargetList(value.submitTargets, 'submitTargets', issues);
  }
  if (value.openSearchKeys !== undefined) {
    validateStringList(value.openSearchKeys, 'openSearchKeys', issues);
  }
  if (value.openSearchKeysGlobal !== undefined) {
    validateStringList(value.openSearchKeysGlobal, 'openSearchKeysGlobal', issues);
  }
  if (value.openSearchKeysGlobalEnabled !== undefined && typeof value.openSearchKeysGlobalEnabled !== 'boolean') {
    issues.push({ field: 'openSearchKeysGlobalEnabled', message: 'should be boolean' });
  }
  if (value.directNavigatePreferred !== undefined && typeof value.directNavigatePreferred !== 'boolean') {
    issues.push({ field: 'directNavigatePreferred', message: 'should be boolean' });
  }
  if (value.directNavigateOnly !== undefined && typeof value.directNavigateOnly !== 'boolean') {
    issues.push({ field: 'directNavigateOnly', message: 'should be boolean' });
  }
  if (value.directNavigateOnMissingInput !== undefined && typeof value.directNavigateOnMissingInput !== 'boolean') {
    issues.push({ field: 'directNavigateOnMissingInput', message: 'should be boolean' });
  }
  if (value.searchUrlTemplate !== undefined && (typeof value.searchUrlTemplate !== 'string' || value.searchUrlTemplate.trim().length === 0)) {
    issues.push({ field: 'searchUrlTemplate', message: 'should be a non-empty string' });
  }
  if (
    value.submitMode !== undefined
    && value.submitMode !== 'click'
    && value.submitMode !== 'pressEnter'
    && value.submitMode !== 'auto'
  ) {
    issues.push({ field: 'submitMode', message: 'should be one of click/pressEnter/auto' });
  }
  if (value.success !== undefined && !isRecord(value.success)) {
    issues.push({ field: 'success', message: 'should be an object' });
  }
  if (value.openSearchTimeoutMs !== undefined && !isPositiveNumber(value.openSearchTimeoutMs)) {
    issues.push({ field: 'openSearchTimeoutMs', message: 'should be a finite number > 0' });
  }
  if (value.successTimeoutMs !== undefined && !isPositiveNumber(value.successTimeoutMs)) {
    issues.push({ field: 'successTimeoutMs', message: 'should be a finite number > 0' });
  }
  if (value.successIntervalMs !== undefined && !isPositiveNumber(value.successIntervalMs)) {
    issues.push({ field: 'successIntervalMs', message: 'should be a finite number > 0' });
  }

  if (issues.length > 0) {
    return issues;
  }
  return mergeIssues([], validateSearchProfile(value as SearchProfile));
};

export const validateSearchProfile = (profile: SearchProfile): SearchProfileValidationIssue[] => {
  const issues: SearchProfileValidationIssue[] = [];
  const navigateRelatedEnabled = Boolean(
    profile.directNavigatePreferred
    || profile.directNavigateOnly
    || profile.directNavigateOnMissingInput
  );

  if (navigateRelatedEnabled && !profile.searchUrlTemplate) {
    issues.push({
      field: 'searchUrlTemplate',
      message: 'directNavigate* enabled but searchUrlTemplate is missing'
    });
  }

  if (profile.directNavigateOnly && !profile.directNavigatePreferred) {
    issues.push({
      field: 'directNavigatePreferred',
      message: 'directNavigateOnly usually requires directNavigatePreferred=true'
    });
  }

  if (profile.openSearchKeysGlobalEnabled && !hasNonEmptyList(profile.openSearchKeysGlobal)) {
    issues.push({
      field: 'openSearchKeysGlobal',
      message: 'openSearchKeysGlobalEnabled=true but no global keys were provided'
    });
  }

  if (profile.submitMode === 'click' && !hasTargets(profile.submitTargets)) {
    issues.push({
      field: 'submitTargets',
      message: 'submitMode=click requires submitTargets'
    });
  }

  if (
    !hasTargets(profile.inputTargets)
    && !profile.searchUrlTemplate
    && !profile.directNavigateOnly
  ) {
    issues.push({
      field: 'inputTargets',
      message: 'inputTargets should be provided when no direct navigation template is configured'
    });
  }

  if (profile.openSearchTimeoutMs !== undefined && !isPositiveNumber(profile.openSearchTimeoutMs)) {
    issues.push({
      field: 'openSearchTimeoutMs',
      message: 'openSearchTimeoutMs should be a finite number > 0'
    });
  }

  if (profile.successTimeoutMs !== undefined && !isPositiveNumber(profile.successTimeoutMs)) {
    issues.push({
      field: 'successTimeoutMs',
      message: 'successTimeoutMs should be a finite number > 0'
    });
  }

  if (profile.successIntervalMs !== undefined && !isPositiveNumber(profile.successIntervalMs)) {
    issues.push({
      field: 'successIntervalMs',
      message: 'successIntervalMs should be a finite number > 0'
    });
  }

  return issues;
};

export const assertValidSearchProfile = (profile: SearchProfile): void => {
  const issues = validateSearchProfile(profile);
  if (issues.length === 0) {
    return;
  }
  const details = issues.map((item) => `${item.field}: ${item.message}`).join('; ');
  throw new Error(`Invalid SearchProfile: ${details}`);
};
