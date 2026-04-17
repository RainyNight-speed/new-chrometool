import type { SearchProfile } from '../flows/types';

export type SuggestedTemplateId = 'cn-complex-dom' | 'cn-antibot-safe';

type SubmitPath = 'click' | 'press';

interface ParsedPathCandidate {
  path: SubmitPath;
  success: boolean;
  flaky: boolean;
  durationMs: number;
  botSuspected: boolean;
  hasComplexDom: boolean;
  inputSelector?: string;
  submitSelector?: string;
}

interface ParsedSiteResult {
  id: string;
  name: string;
  url: string;
  difficulty?: string;
  paths: ParsedPathCandidate[];
}

export interface SmokeTemplateSuggestion {
  siteId: string;
  siteName: string;
  siteUrl: string;
  difficulty?: string;
  selectedPath: SubmitPath;
  score: number;
  templateId: SuggestedTemplateId;
  profilePatch: SearchProfile;
  reasons: string[];
}

export interface SmokeTemplateSkippedSite {
  siteId: string;
  siteName: string;
  reason: 'NO_SUCCESS_PATH';
}

export interface SmokeTemplateSuggestionsReport {
  generatedAt: string;
  sourceRunId: string;
  sourceGeneratedAt: string;
  totalSites: number;
  suggestedSites: number;
  skippedSites: SmokeTemplateSkippedSite[];
  suggestions: SmokeTemplateSuggestion[];
}

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

const asString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const asBoolean = (value: unknown): boolean => value === true;

const asNumber = (value: unknown, fallback = 0): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
};

const asSubmitPath = (value: unknown): SubmitPath | undefined => {
  if (value === 'click' || value === 'press') {
    return value;
  }
  return undefined;
};

const extractStableSelector = (value: unknown): string | undefined => {
  const record = asRecord(value);
  if (!record) {
    return undefined;
  }
  return asString(record.selector);
};

const parsePathCandidate = (value: unknown): ParsedPathCandidate | null => {
  const record = asRecord(value);
  if (!record) {
    return null;
  }
  const path = asSubmitPath(record.path);
  if (!path) {
    return null;
  }
  const diagnostics = asRecord(record.diagnostics);
  const bot = asRecord(diagnostics?.bot);
  const environment = asRecord(diagnostics?.environment);
  const candidate: ParsedPathCandidate = {
    path,
    success: asBoolean(record.success),
    flaky: asBoolean(record.flaky),
    durationMs: asNumber(record.durationMs),
    botSuspected: asBoolean(bot?.suspected),
    hasComplexDom: asBoolean(environment?.hasComplexDom)
  };
  const inputSelector = extractStableSelector(record.usedInputTarget);
  if (inputSelector) {
    candidate.inputSelector = inputSelector;
  }
  const submitSelector = extractStableSelector(record.usedSubmitTarget);
  if (submitSelector) {
    candidate.submitSelector = submitSelector;
  }
  return candidate;
};

const parseSiteResult = (value: unknown): ParsedSiteResult | null => {
  const record = asRecord(value);
  if (!record) {
    return null;
  }
  const id = asString(record.id);
  const name = asString(record.name);
  const url = asString(record.url);
  const rawPaths = Array.isArray(record.paths) ? record.paths : [];
  if (!id || !name || !url) {
    return null;
  }
  const paths = rawPaths
    .map((item) => parsePathCandidate(item))
    .filter((item): item is ParsedPathCandidate => item !== null);
  const site: ParsedSiteResult = {
    id,
    name,
    url,
    paths
  };
  const difficulty = asString(record.difficulty);
  if (difficulty) {
    site.difficulty = difficulty;
  }
  return site;
};

const computePathScore = (path: ParsedPathCandidate): number => {
  let score = 0;
  if (!path.flaky) {
    score += 3;
  }
  if (path.inputSelector) {
    score += 2;
  }
  if (path.path === 'press' || path.submitSelector) {
    score += 2;
  }
  if (!path.botSuspected) {
    score += 1;
  }
  if (path.hasComplexDom) {
    score += 1;
  }
  const durationBonus = Math.max(0, 1 - (Math.max(path.durationMs, 0) / 15000));
  return Number((score + durationBonus).toFixed(3));
};

const pickBestPath = (paths: ParsedPathCandidate[]): (ParsedPathCandidate & { score: number }) | null => {
  const successful = paths
    .filter((item) => item.success)
    .map((item) => ({ ...item, score: computePathScore(item) }));
  if (successful.length === 0) {
    return null;
  }
  successful.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    if (left.durationMs !== right.durationMs) {
      return left.durationMs - right.durationMs;
    }
    if (left.path === right.path) {
      return 0;
    }
    return left.path === 'click' ? -1 : 1;
  });
  return successful[0] ?? null;
};

const resolveTemplateId = (path: ParsedPathCandidate): SuggestedTemplateId => {
  if (path.botSuspected || path.path === 'press') {
    return 'cn-antibot-safe';
  }
  return 'cn-complex-dom';
};

const buildReasons = (
  templateId: SuggestedTemplateId,
  path: ParsedPathCandidate
): string[] => {
  const reasons: string[] = [];
  reasons.push(`selected-path:${path.path}`);
  if (templateId === 'cn-antibot-safe') {
    reasons.push('anti-bot-safe');
  }
  if (path.hasComplexDom) {
    reasons.push('complex-dom-detected');
  }
  if (path.botSuspected) {
    reasons.push('bot-suspected');
  }
  if (path.inputSelector) {
    reasons.push('stable-input-selector');
  }
  if (path.submitSelector && path.path === 'click') {
    reasons.push('stable-submit-selector');
  }
  return reasons;
};

const buildProfilePatch = (path: ParsedPathCandidate): SearchProfile => {
  const submitMode: SearchProfile['submitMode'] = path.path === 'press' ? 'pressEnter' : 'click';
  const profilePatch: SearchProfile = {
    submitMode
  };
  if (path.inputSelector) {
    profilePatch.inputTargets = [{ selector: path.inputSelector }];
  }
  if (path.submitSelector && submitMode === 'click') {
    profilePatch.submitTargets = [{ selector: path.submitSelector }];
  }
  return profilePatch;
};

export const buildSmokeTemplateSuggestions = (latest: unknown): SmokeTemplateSuggestionsReport => {
  const root = asRecord(latest);
  const sourceRunId = asString(root?.runId) ?? 'unknown-run';
  const sourceGeneratedAt = asString(root?.generatedAt) ?? new Date(0).toISOString();
  const rawResults = Array.isArray(root?.results) ? root.results : [];
  const sites = rawResults
    .map((item) => parseSiteResult(item))
    .filter((item): item is ParsedSiteResult => item !== null);

  const suggestions: SmokeTemplateSuggestion[] = [];
  const skippedSites: SmokeTemplateSkippedSite[] = [];

  for (const site of sites) {
    const selected = pickBestPath(site.paths);
    if (!selected) {
      skippedSites.push({
        siteId: site.id,
        siteName: site.name,
        reason: 'NO_SUCCESS_PATH'
      });
      continue;
    }
    const templateId = resolveTemplateId(selected);
    const suggestion: SmokeTemplateSuggestion = {
      siteId: site.id,
      siteName: site.name,
      siteUrl: site.url,
      selectedPath: selected.path,
      score: selected.score,
      templateId,
      profilePatch: buildProfilePatch(selected),
      reasons: buildReasons(templateId, selected)
    };
    if (site.difficulty) {
      suggestion.difficulty = site.difficulty;
    }
    suggestions.push(suggestion);
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceRunId,
    sourceGeneratedAt,
    totalSites: sites.length,
    suggestedSites: suggestions.length,
    skippedSites,
    suggestions
  };
};
