import { evaluateSmokeGate, type SmokeGateThresholds } from './smoke-gate';

type BucketEntry = { name: string; count: number };
type GateCheckSummary = { key: string; actual: number; expected: string; message: string };
type TemplateId = 'cn-complex-dom' | 'cn-antibot-safe' | 'unknown';

export interface SmokeRegressionReport {
  generatedAt: string;
  profile?: string;
  overview: {
    totalSites: number;
    totalPaths: number;
    adjustedSuccessRate: number;
    blockedRate: number;
    averageSiteDurationMs: number;
  };
  gate: {
    pass: boolean;
    severity: 'PASS' | 'WARN' | 'FAIL';
    failedChecks: GateCheckSummary[];
  };
  failures: {
    topBuckets: BucketEntry[];
    topLayers: BucketEntry[];
    failedPathCount: number;
  };
  trend: {
    hotBuckets: Array<{ bucket: string; count: number; rate: number }>;
    risingBuckets: Array<{ bucket: string; prevCount: number; currentCount: number; delta: number }>;
    complexDomRegressionFlagged: boolean;
    complexDomRegressionReasons: string[];
  };
  templates: {
    suggestedSites: number;
    skippedSites: number;
    byTemplate: Record<TemplateId, number>;
  };
  recommendations: string[];
}

export interface BuildSmokeRegressionReportInput {
  latest: unknown;
  compare?: unknown;
  trend?: unknown;
  templateSuggestions?: unknown;
  thresholds?: Partial<SmokeGateThresholds>;
  allowBuckets?: string[];
  profile?: string;
}

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

const asNumber = (value: unknown, fallback = 0): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
};

const asString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => asString(item))
    .filter((item): item is string => Boolean(item));
};

const asNumberMap = (value: unknown): Record<string, number> => {
  const record = asRecord(value);
  if (!record) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, item] of Object.entries(record)) {
    if (typeof item === 'number' && Number.isFinite(item) && item >= 0) {
      result[key] = item;
    }
  }
  return result;
};

const takeTopEntries = (value: Record<string, number>, limit = 5): BucketEntry[] => {
  return Object.entries(value)
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count)
    .slice(0, limit);
};

const detectTemplateId = (value: unknown): TemplateId => {
  if (value === 'cn-complex-dom' || value === 'cn-antibot-safe') {
    return value;
  }
  return 'unknown';
};

const buildTemplateSummary = (templateSuggestions: unknown): SmokeRegressionReport['templates'] => {
  const root = asRecord(templateSuggestions);
  const suggestions = Array.isArray(root?.suggestions) ? root.suggestions : [];
  const skippedSites = Array.isArray(root?.skippedSites) ? root.skippedSites.length : 0;
  const byTemplate: Record<TemplateId, number> = {
    'cn-complex-dom': 0,
    'cn-antibot-safe': 0,
    unknown: 0
  };
  for (const item of suggestions) {
    const record = asRecord(item);
    const templateId = detectTemplateId(record?.templateId);
    byTemplate[templateId] += 1;
  }
  return {
    suggestedSites: suggestions.length,
    skippedSites,
    byTemplate
  };
};

const buildTrendSummary = (trendValue: unknown): SmokeRegressionReport['trend'] => {
  const root = asRecord(trendValue);
  const insights = asRecord(root?.insights);
  const rawHotBuckets = Array.isArray(insights?.hotBuckets) ? insights.hotBuckets : [];
  const hotBuckets = rawHotBuckets
    .map((item) => {
      const record = asRecord(item);
      const bucket = asString(record?.bucket);
      if (!bucket) {
        return null;
      }
      return {
        bucket,
        count: asNumber(record?.count),
        rate: asNumber(record?.rate)
      };
    })
    .filter((item): item is { bucket: string; count: number; rate: number } => item !== null);
  const rawRisingBuckets = Array.isArray(insights?.risingBuckets) ? insights.risingBuckets : [];
  const risingBuckets = rawRisingBuckets
    .map((item) => {
      const record = asRecord(item);
      const bucket = asString(record?.bucket);
      if (!bucket) {
        return null;
      }
      return {
        bucket,
        prevCount: asNumber(record?.prevCount),
        currentCount: asNumber(record?.currentCount),
        delta: asNumber(record?.delta)
      };
    })
    .filter((item): item is { bucket: string; prevCount: number; currentCount: number; delta: number } => item !== null)
    .sort((left, right) => right.delta - left.delta);
  const complexDomRegression = asRecord(asRecord(insights?.complexDom)?.regression);
  return {
    hotBuckets,
    risingBuckets,
    complexDomRegressionFlagged: complexDomRegression?.flagged === true,
    complexDomRegressionReasons: asStringArray(complexDomRegression?.reasons)
  };
};

const round4 = (value: number): number => Number(value.toFixed(4));

const buildRecommendations = (report: Omit<SmokeRegressionReport, 'generatedAt'>): string[] => {
  const recommendations: string[] = [];
  if (!report.gate.pass) {
    for (const check of report.gate.failedChecks.slice(0, 3)) {
      recommendations.push(`Prioritize failed gate check ${check.key} (actual=${check.actual}, expected=${check.expected})`);
    }
  }
  if (report.trend.risingBuckets.length > 0) {
    const first = report.trend.risingBuckets[0];
    if (first) {
      recommendations.push(`Failure bucket ${first.bucket} is rising (delta=${first.delta}); run focused regression first`);
    }
  }
  if (report.trend.complexDomRegressionFlagged) {
    recommendations.push(
      `Complex-DOM regression signal detected: ${report.trend.complexDomRegressionReasons.join(', ') || 'UNKNOWN'}`
    );
  }
  if (report.templates.suggestedSites === 0) {
    recommendations.push('No template suggestions found; run smoke:template:suggest before triage');
  } else if (report.templates.byTemplate['cn-antibot-safe'] > report.templates.byTemplate['cn-complex-dom']) {
    recommendations.push('anti-bot-safe dominates current suggestions; prioritize submit-path and anti-bot checks');
  }
  if (recommendations.length === 0) {
    recommendations.push('No high-priority regression risk detected; continue planned site expansion and trend tracking');
  }
  return recommendations;
};

export const buildSmokeRegressionReport = (input: BuildSmokeRegressionReportInput): SmokeRegressionReport => {
  const latest = asRecord(input.latest) ?? {};
  const gateInput: Parameters<typeof evaluateSmokeGate>[0] = { latest };
  const compare = asRecord(input.compare);
  const trend = asRecord(input.trend);
  if (compare) {
    gateInput.compare = compare;
  }
  if (trend) {
    gateInput.trend = trend;
  }
  if (input.thresholds) {
    gateInput.thresholds = input.thresholds;
  }
  if (input.allowBuckets) {
    gateInput.allowBuckets = input.allowBuckets;
  }
  const gate = evaluateSmokeGate(gateInput);
  const failedChecks: GateCheckSummary[] = gate.checks
    .filter((item) => !item.pass)
    .map((item) => ({
      key: item.key,
      actual: item.actual,
      expected: item.expected,
      message: item.message
    }));
  const totalPaths = asNumber(latest.totalPaths);
  const blockedTotalPaths = asNumber(latest.blockedTotalPaths);
  const blockedRate = totalPaths > 0 ? blockedTotalPaths / totalPaths : 0;
  const reportBase: Omit<SmokeRegressionReport, 'generatedAt'> = {
    overview: {
      totalSites: asNumber(latest.totalSites),
      totalPaths,
      adjustedSuccessRate: round4(asNumber(latest.adjustedSuccessRate)),
      blockedRate: round4(blockedRate),
      averageSiteDurationMs: Math.round(asNumber(latest.averageSiteDurationMs))
    },
    gate: {
      pass: gate.pass,
      severity: gate.severity,
      failedChecks
    },
    failures: {
      topBuckets: takeTopEntries(asNumberMap(latest.failureBuckets)),
      topLayers: takeTopEntries(asNumberMap(latest.failureLayers)),
      failedPathCount: Array.isArray(latest.failedPaths) ? latest.failedPaths.length : 0
    },
    trend: buildTrendSummary(input.trend),
    templates: buildTemplateSummary(input.templateSuggestions),
    recommendations: []
  };
  if (input.profile) {
    reportBase.profile = input.profile;
  }
  reportBase.recommendations = buildRecommendations(reportBase);
  return {
    generatedAt: new Date().toISOString(),
    ...reportBase
  };
};

const renderBucketList = (items: BucketEntry[], emptyText: string): string => {
  if (items.length === 0) {
    return `- ${emptyText}\n`;
  }
  return items.map((item) => `- ${item.name}: ${item.count}`).join('\n') + '\n';
};

export const renderSmokeRegressionReportMarkdown = (report: SmokeRegressionReport): string => {
  const lines: string[] = [];
  lines.push('# Smoke Regression Report');
  lines.push('');
  lines.push(`- generatedAt: ${report.generatedAt}`);
  if (report.profile) {
    lines.push(`- thresholdProfile: ${report.profile}`);
  }
  lines.push(`- gate: ${report.gate.severity}`);
  lines.push('');
  lines.push('## Overview');
  lines.push('');
  lines.push(`- totalSites: ${report.overview.totalSites}`);
  lines.push(`- totalPaths: ${report.overview.totalPaths}`);
  lines.push(`- adjustedSuccessRate: ${report.overview.adjustedSuccessRate}`);
  lines.push(`- blockedRate: ${report.overview.blockedRate}`);
  lines.push(`- averageSiteDurationMs: ${report.overview.averageSiteDurationMs}`);
  lines.push('');
  lines.push('## Failures');
  lines.push('');
  lines.push(`- failedPathCount: ${report.failures.failedPathCount}`);
  lines.push('- topFailureBuckets:');
  lines.push(renderBucketList(report.failures.topBuckets, 'none').trimEnd());
  lines.push('- topFailureLayers:');
  lines.push(renderBucketList(report.failures.topLayers, 'none').trimEnd());
  lines.push('');
  lines.push('## Trend');
  lines.push('');
  lines.push(`- complexDomRegressionFlagged: ${report.trend.complexDomRegressionFlagged}`);
  lines.push(`- complexDomRegressionReasons: ${report.trend.complexDomRegressionReasons.join(', ') || 'none'}`);
  lines.push(`- hotBuckets: ${report.trend.hotBuckets.length}`);
  lines.push(`- risingBuckets: ${report.trend.risingBuckets.length}`);
  lines.push('');
  lines.push('## Templates');
  lines.push('');
  lines.push(`- suggestedSites: ${report.templates.suggestedSites}`);
  lines.push(`- skippedSites: ${report.templates.skippedSites}`);
  lines.push(`- byTemplate.cn-complex-dom: ${report.templates.byTemplate['cn-complex-dom']}`);
  lines.push(`- byTemplate.cn-antibot-safe: ${report.templates.byTemplate['cn-antibot-safe']}`);
  lines.push(`- byTemplate.unknown: ${report.templates.byTemplate.unknown}`);
  lines.push('');
  lines.push('## Gate Failures');
  lines.push('');
  if (report.gate.failedChecks.length === 0) {
    lines.push('- none');
  } else {
    for (const check of report.gate.failedChecks) {
      lines.push(`- ${check.key}: actual=${check.actual}, expected=${check.expected}, message=${check.message}`);
    }
  }
  lines.push('');
  lines.push('## Recommendations');
  lines.push('');
  for (const item of report.recommendations) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  return lines.join('\n');
};
