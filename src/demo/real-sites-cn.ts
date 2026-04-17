import path from 'node:path';
import { connectBrowser } from '../cdp/browser-connector';
import type { BrowserSession } from '../cdp/browser-connector';
import { TraceRecorder } from '../trace/trace-recorder';
import { runSearchFlow } from '../flows/search-flow';
import type { SearchFlowInput, SearchFlowResult, SearchProfile } from '../flows/types';
import { isAutomationError } from '../shared/errors';
import { getFailureLayer } from '../shared/error-layer';
import type { TargetDescriptor } from '../locator/types';
import type { NetworkObserver } from '../cdp/network-observer';
import type { PageSession } from '../cdp/page-session';
import type { StateCondition } from '../state/types';
import { buildComplexDomTrendInsights } from '../smoke/complex-dom-trend';
import { pruneSmokeHistory } from '../smoke/history-retention';
import { buildBaselineAuditEntry, type BaselineAuditSource } from '../smoke/baseline-audit';
import { cleanupStaleReportFiles } from '../smoke/stale-report-cleanup';

type Difficulty = 'easy' | 'hard';
type SubmitPath = 'click' | 'press';

interface SiteCase {
  id: string;
  name: string;
  url: string;
  keyword: string;
  difficulty: Difficulty;
  batch?: string;
  profile: SearchProfile;
  knownFlakyPaths?: SubmitPath[];
  beforeFill?: (page: PageSession, context: RunContext) => Promise<void>;
  waitFor: () => StateCondition;
}

interface SiteCaseConfig {
  id: string;
  name: string;
  url: string;
  keyword: string;
  difficulty: Difficulty;
  enabled?: boolean;
  batch?: string;
  profile: SearchProfile;
  knownFlakyPaths?: SubmitPath[];
  waitFor: SimpleCondition[];
}

interface RunContext {
  trace: TraceRecorder;
  networkObserver?: NetworkObserver;
}

interface SnapshotInsight {
  url: string;
  title: string;
  inputCandidateCount: number;
  submitCandidateCount: number;
}

interface PathResult {
  path: SubmitPath;
  success: boolean;
  flaky?: boolean | undefined;
  durationMs: number;
  snapshot: SnapshotInsight;
  diagnostics?: SearchFlowResult['diagnostics'];
  usedInputTarget?: TargetDescriptor | undefined;
  usedSubmitTarget?: TargetDescriptor | undefined;
  error?: { name: string; message: string; code?: string; layer?: string; details?: unknown };
  trace: { runId: string; outputDir: string; tracePath: string; reportPath: string };
  network?: { total: number; failed: number } | undefined;
}

interface FailedPathSummary {
  siteId: string;
  siteName: string;
  path: SubmitPath;
  errorName: string;
  errorCode?: string | undefined;
  errorLayer?: string | undefined;
  errorBucket: string;
  message: string;
  flaky?: boolean | undefined;
  recoveryAttempts: number;
  recoveryTotalWaitMs: number;
  recoveryStrategies: string[];
  botSignalCount: number;
  botSignalKeywords: string[];
}

interface RecoveryDiagnosticsShape {
  attempts: number;
  recovered: boolean;
  totalWaitMs: number;
  strategiesUsed: string[];
}

interface BotSignalShape {
  source: string;
  keyword: string;
  text: string;
}

interface BotDiagnosticsShape {
  suspected: boolean;
  signalCount: number;
  signals: BotSignalShape[];
}

interface EnvironmentDiagnosticsShape {
  hasIframe?: boolean;
  hasShadowDom?: boolean;
  hasComplexDom: boolean;
}

interface ComplexityBucketStats {
  totalPaths: number;
  successPaths: number;
  successRate: number;
}

interface ComplexDomStats {
  detectionCoverage: number;
  complex: ComplexityBucketStats;
  normal: ComplexityBucketStats;
  unknown: ComplexityBucketStats;
}

interface MixedDomStats {
  totalPaths: number;
  successPaths: number;
  successRate: number;
}

interface SiteResult {
  id: string;
  name: string;
  url: string;
  keyword: string;
  difficulty: Difficulty;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  paths: PathResult[];
}

const outputDir = path.resolve(process.cwd(), 'output', 'real-sites-cn');
const runIdBase = `real-sites-cn-${Date.now()}`;

const buildTrace = (siteId: string, pathId: SubmitPath, debug: boolean) => {
  return new TraceRecorder({ outputDir, runId: `${runIdBase}-${siteId}-${pathId}`, debug });
};

type SimpleCondition =
  | { kind: 'text'; text: string }
  | { kind: 'url'; url: string }
  | { kind: 'title'; title: string };

const anyCondition = (conditions: SimpleCondition[]): StateCondition => ({ kind: 'any', conditions });

const serializeError = (error: unknown) => {
  if (isAutomationError(error)) {
    return {
      name: error.name,
      message: error.message,
      code: error.code,
      layer: getFailureLayer(error),
      details: error.details
    };
  }
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  return { name: 'UnknownError', message: String(error) };
};

const classifyFailureBucket = (error?: { name: string; message: string; code?: string; details?: unknown }): string => {
  if (!error) {
    return 'UNKNOWN';
  }
  const details = error.details as {
    lastObservation?: { observations?: unknown[] };
    flowDiagnostics?: { bot?: { suspected?: unknown; signalCount?: unknown } };
  } | undefined;
  const botSignalsFromFlow = details?.flowDiagnostics?.bot;
  if (
    botSignalsFromFlow
    && (botSignalsFromFlow.suspected === true
      || (typeof botSignalsFromFlow.signalCount === 'number' && botSignalsFromFlow.signalCount > 0))
  ) {
    return 'BOT_CHALLENGE';
  }
  const observations = Array.isArray(details?.lastObservation?.observations)
    ? details.lastObservation.observations.map((item) => String(item).toLowerCase())
    : [];
  const matchedChallenge = observations.some((item) =>
    item.includes('captcha')
      || item.includes('antispider')
      || item.includes('安全验证')
      || item.includes('百度安全验证')
  );
  if (matchedChallenge) {
    return 'BOT_CHALLENGE';
  }
  return error.code ?? error.name;
};

const asRecoveryDiagnostics = (value: unknown): RecoveryDiagnosticsShape | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const data = value as Record<string, unknown>;
  const attempts = typeof data.attempts === 'number' ? data.attempts : 0;
  const recovered = data.recovered === true;
  const totalWaitMs = typeof data.totalWaitMs === 'number' ? data.totalWaitMs : 0;
  const strategiesUsed = Array.isArray(data.strategiesUsed)
    ? data.strategiesUsed.map((item) => String(item)).filter((item) => item.length > 0)
    : [];
  if (attempts <= 0 && totalWaitMs <= 0 && strategiesUsed.length === 0 && !recovered) {
    return undefined;
  }
  return {
    attempts,
    recovered,
    totalWaitMs,
    strategiesUsed
  };
};

const asBotDiagnostics = (value: unknown): BotDiagnosticsShape | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const data = value as Record<string, unknown>;
  const suspected = data.suspected === true;
  const signalCount = typeof data.signalCount === 'number' ? data.signalCount : 0;
  const signals = Array.isArray(data.signals)
    ? data.signals
      .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
      .map((item) => {
        const raw = item as Record<string, unknown>;
        return {
          source: typeof raw.source === 'string' ? raw.source : 'unknown',
          keyword: typeof raw.keyword === 'string' ? raw.keyword : 'unknown',
          text: typeof raw.text === 'string' ? raw.text : ''
        };
      })
      .filter((item) => item.keyword.length > 0)
    : [];
  if (!suspected && signalCount <= 0 && signals.length === 0) {
    return undefined;
  }
  return {
    suspected: suspected || signalCount > 0 || signals.length > 0,
    signalCount: Math.max(signalCount, signals.length),
    signals
  };
};

const asEnvironmentDiagnostics = (value: unknown): EnvironmentDiagnosticsShape | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const data = value as Record<string, unknown>;
  if (typeof data.hasComplexDom !== 'boolean') {
    return undefined;
  }
  const result: EnvironmentDiagnosticsShape = {
    hasComplexDom: data.hasComplexDom
  };
  if (typeof data.hasIframe === 'boolean') {
    result.hasIframe = data.hasIframe;
  }
  if (typeof data.hasShadowDom === 'boolean') {
    result.hasShadowDom = data.hasShadowDom;
  }
  return result;
};

const extractRecoveryDiagnosticsFromError = (
  error?: { details?: unknown } | undefined
): RecoveryDiagnosticsShape | undefined => {
  if (!error || !error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
    return undefined;
  }
  const recovery = (error.details as Record<string, unknown>).recovery;
  return asRecoveryDiagnostics(recovery);
};

const extractBotDiagnosticsFromError = (
  error?: { details?: unknown } | undefined
): BotDiagnosticsShape | undefined => {
  if (!error || !error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
    return undefined;
  }
  const details = error.details as Record<string, unknown>;
  const flowDiagnostics = details.flowDiagnostics;
  if (!flowDiagnostics || typeof flowDiagnostics !== 'object' || Array.isArray(flowDiagnostics)) {
    return undefined;
  }
  const bot = (flowDiagnostics as Record<string, unknown>).bot;
  return asBotDiagnostics(bot);
};

const extractEnvironmentDiagnosticsFromError = (
  error?: { details?: unknown } | undefined
): EnvironmentDiagnosticsShape | undefined => {
  if (!error || !error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
    return undefined;
  }
  const details = error.details as Record<string, unknown>;
  const flowDiagnostics = details.flowDiagnostics;
  if (!flowDiagnostics || typeof flowDiagnostics !== 'object' || Array.isArray(flowDiagnostics)) {
    return undefined;
  }
  const environment = (flowDiagnostics as Record<string, unknown>).environment;
  return asEnvironmentDiagnostics(environment);
};

const resolveComplexDomFlag = (pathResult: PathResult): boolean | undefined => {
  const successFlag = asEnvironmentDiagnostics(pathResult.diagnostics?.environment)?.hasComplexDom;
  if (typeof successFlag === 'boolean') {
    return successFlag;
  }
  return extractEnvironmentDiagnosticsFromError(pathResult.error)?.hasComplexDom;
};

const resolveMixedDomFlag = (pathResult: PathResult): boolean | undefined => {
  const successEnv = asEnvironmentDiagnostics(pathResult.diagnostics?.environment);
  if (successEnv && typeof successEnv.hasIframe === 'boolean' && typeof successEnv.hasShadowDom === 'boolean') {
    return successEnv.hasIframe && successEnv.hasShadowDom;
  }
  const errorEnv = extractEnvironmentDiagnosticsFromError(pathResult.error);
  if (errorEnv && typeof errorEnv.hasIframe === 'boolean' && typeof errorEnv.hasShadowDom === 'boolean') {
    return errorEnv.hasIframe && errorEnv.hasShadowDom;
  }
  return undefined;
};

const withComplexityRate = (value: { totalPaths: number; successPaths: number }): ComplexityBucketStats => ({
  totalPaths: value.totalPaths,
  successPaths: value.successPaths,
  successRate: value.totalPaths > 0 ? Number((value.successPaths / value.totalPaths).toFixed(2)) : 1
});

const runPath = async (browser: BrowserSession, site: SiteCase, pathId: SubmitPath): Promise<PathResult> => {
  const trace = buildTrace(site.id, pathId, site.difficulty === 'hard');
  const startedAt = Date.now();
  let networkObserver: NetworkObserver | undefined;
  let page: PageSession | undefined;
  let snapshotInsight: SnapshotInsight | undefined;
  let usedInputTarget: TargetDescriptor | undefined;
  let usedSubmitTarget: TargetDescriptor | undefined;
  let flowResult: SearchFlowResult | undefined;

  try {
    page = await browser.openPage('about:blank');
    trace.setPageId(page.targetId);
    await page.navigate(site.url);
    networkObserver = page.createNetworkObserver();
    await networkObserver.start();

    if (site.beforeFill) {
      await site.beforeFill(page, { trace, networkObserver });
    }

    const flowInput: SearchFlowInput = {
      ...site.profile,
      query: { value: site.keyword },
      submitMode: pathId === 'press' ? 'pressEnter' : (site.profile.submitMode ?? 'auto'),
      success: site.waitFor(),
      trace,
      networkObserver,
      readiness: {
        includeNetworkCheck: false
      }
    };

    flowResult = await runSearchFlow(page, flowInput);

    if (flowResult.snapshot) {
      snapshotInsight = flowResult.snapshot;
    }
    usedInputTarget = flowResult.inputTarget;
    usedSubmitTarget = flowResult.submitTarget;

    await trace.flush();

    return {
      path: pathId,
      success: true,
      durationMs: Date.now() - startedAt,
      snapshot: snapshotInsight ?? {
        url: site.url,
        title: '',
        inputCandidateCount: 0,
        submitCandidateCount: 0
      },
      diagnostics: flowResult?.diagnostics,
      usedInputTarget,
      usedSubmitTarget,
      trace: {
        runId: trace.getRunId(),
        outputDir: trace.getOutputDir(),
        tracePath: path.join(trace.getOutputDir(), `${trace.getRunId()}.trace.jsonl`),
        reportPath: path.join(trace.getOutputDir(), `${trace.getRunId()}.report.json`)
      },
      network: networkObserver.getSummary()
    };
  } catch (error) {
    await trace.flush();
    return {
      path: pathId,
      success: false,
      durationMs: Date.now() - startedAt,
      snapshot: snapshotInsight ?? {
        url: site.url,
        title: '',
        inputCandidateCount: 0,
        submitCandidateCount: 0
      },
      usedInputTarget,
      usedSubmitTarget,
      error: serializeError(error),
      trace: {
        runId: trace.getRunId(),
        outputDir: trace.getOutputDir(),
        tracePath: path.join(trace.getOutputDir(), `${trace.getRunId()}.trace.jsonl`),
        reportPath: path.join(trace.getOutputDir(), `${trace.getRunId()}.report.json`)
      },
      network: networkObserver?.getSummary()
    };
  } finally {
    if (page) {
      try {
        await page.close();
      } catch (closeError) {
        void closeError;
      }
    }
  }
};

const runSite = async (browser: BrowserSession, site: SiteCase): Promise<SiteResult> => {
  const startedAt = new Date();
  const [clickPath, pressPath] = await Promise.all([
    runPath(browser, site, 'click'),
    runPath(browser, site, 'press')
  ]);
  const paths: PathResult[] = [clickPath, pressPath];
  const knownFlaky = new Set(site.knownFlakyPaths ?? []);
  const pathsWithMeta = paths.map((pathResult) => ({
    ...pathResult,
    flaky: knownFlaky.has(pathResult.path)
  }));
  const endedAt = new Date();

  return {
    id: site.id,
    name: site.name,
    url: site.url,
    keyword: site.keyword,
    difficulty: site.difficulty,
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    durationMs: endedAt.getTime() - startedAt.getTime(),
    paths: pathsWithMeta
  };
};

const runSites = async (
  browser: BrowserSession,
  sites: SiteCase[],
  concurrency: number
): Promise<SiteResult[]> => {
  const normalizedConcurrency = Math.max(1, Math.min(2, Math.floor(concurrency)));
  const results: Array<SiteResult | undefined> = new Array(sites.length);
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < sites.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await runSite(browser, sites[index]!);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(normalizedConcurrency, sites.length) }, () => worker())
  );

  return results.filter((item): item is SiteResult => item !== undefined);
};

const baseSites: SiteCase[] = [
  {
    id: 'runoob',
    name: 'Runoob Search',
    url: 'https://www.runoob.com/',
    keyword: 'TypeScript',
    difficulty: 'easy',
    batch: 'base',
    profile: {
      openSearch: [
        { text: '搜索', role: 'button' },
        { text: '搜索', role: 'textbox' }
      ],
      inputTargets: [
        { selector: '#s' },
        { placeholder: '搜索……' },
        { placeholder: '搜索' },
        { label: '搜索' },
        { role: 'textbox' },
        { role: 'searchbox' }
      ],
      submitTargets: [
        { text: '搜索', role: 'button' },
        { selector: 'button[type="submit"]' }
      ]
    },
    waitFor: () =>
      anyCondition([
        { kind: 'url', url: 'TypeScript' },
        { kind: 'title', title: 'TypeScript' },
        { kind: 'text', text: 'TypeScript' }
      ])
  },
  {
    id: 'mdn-zh',
    name: 'MDN zh-CN Search',
    url: 'https://developer.mozilla.org/zh-CN/',
    keyword: 'fetch',
    difficulty: 'easy',
    batch: 'base',
    profile: {
      openSearch: [
        { text: 'Search the site', role: 'button' },
        { text: '搜索', role: 'button' },
        { text: 'Search', role: 'button' },
        { label: 'Search the site', role: 'button' }
      ],
      openSearchKeys: ['Enter'],
      openSearchKeysGlobal: ['/', 'Enter'],
      openSearchKeysGlobalEnabled: true,
      openSearchTimeoutMs: 12000,
      searchUrlTemplate: 'https://developer.mozilla.org/zh-CN/search?q={query}',
      inputTargets: [
        { selector: 'html > body > div:nth-of-type(2) > div > mdn-site-search >>> div > div > input' },
        { selector: 'dialog > form > input' },
        { placeholder: '搜索' },
        { placeholder: 'Search' },
        { label: '搜索' },
        { label: 'Search' },
        { role: 'textbox' },
        { role: 'searchbox' }
      ],
      submitTargets: [
        { text: '搜索', role: 'button' },
        { text: 'Search', role: 'button' },
        { selector: 'button[type="submit"]' }
      ]
    },
    waitFor: () =>
      anyCondition([
        { kind: 'url', url: 'search' },
        { kind: 'url', url: 'fetch' },
        { kind: 'title', title: 'fetch' },
        { kind: 'text', text: 'fetch' }
      ])
  },
  {
    id: 'vue-zh',
    name: 'Vue zh-CN Search',
    url: 'https://cn.vuejs.org/',
    keyword: 'watch',
    difficulty: 'hard',
    batch: 'base',
    knownFlakyPaths: ['click'],
    profile: {
      openSearch: [
        { selector: '.DocSearch-Button' },
        { text: '搜索', role: 'button' },
        { text: 'Search', role: 'button' },
        { label: '搜索', role: 'button' }
      ],
      openSearchKeys: ['Enter'],
      openSearchKeysGlobal: ['/'],
      openSearchKeysGlobalEnabled: true,
      openSearchTimeoutMs: 12000,
      successTimeoutMs: 4000,
      inputTargets: [
        { selector: '#docsearch-input' },
        { selector: '.DocSearch-Input' },
        { placeholder: '搜索文档' },
        { placeholder: '搜索' },
        { placeholder: 'Search' },
        { label: '搜索' },
        { role: 'searchbox' }
      ],
      submitTargets: [
        { text: '搜索', role: 'button' },
        { text: 'Search', role: 'button' },
        { selector: 'button[aria-label*="搜索"]' },
        { selector: 'button[aria-label*="Search"]' }
      ]
    },
    waitFor: () =>
      anyCondition([
        { kind: 'text', text: 'watch' },
        { kind: 'url', url: 'watch' },
        { kind: 'title', title: 'watch' }
      ])
  }
];

const fsWriteJson = async (filePath: string, payload: unknown) => {
  const fs = await import('node:fs/promises');
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2), 'utf8');
};

const fsReadJson = async (filePath: string): Promise<unknown | null> => {
  try {
    const fs = await import('node:fs/promises');
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as unknown;
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
};

const readArgValue = (flag: string): string | undefined => {
  const directIndex = process.argv.indexOf(flag);
  if (directIndex >= 0) {
    return process.argv[directIndex + 1];
  }
  const prefix = `${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
};

const readArgList = (flag: string): string[] => {
  const raw = readArgValue(flag);
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
};

const readArgNumber = (flag: string): number | undefined => {
  const raw = readArgValue(flag);
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.floor(value);
};

const readEnvNumber = (name: string): number | undefined => {
  const raw = process.env[name];
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.floor(value);
};

const isSimpleCondition = (value: unknown): value is SimpleCondition => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const data = value as Record<string, unknown>;
  if (data.kind === 'text') {
    return typeof data.text === 'string' && data.text.length > 0;
  }
  if (data.kind === 'url') {
    return typeof data.url === 'string' && data.url.length > 0;
  }
  if (data.kind === 'title') {
    return typeof data.title === 'string' && data.title.length > 0;
  }
  return false;
};

const isSubmitPath = (value: unknown): value is SubmitPath => value === 'click' || value === 'press';

const toSiteCase = (config: SiteCaseConfig): SiteCase => {
  const site: SiteCase = {
    id: config.id,
    name: config.name,
    url: config.url,
    keyword: config.keyword,
    difficulty: config.difficulty,
    profile: config.profile,
    waitFor: () => anyCondition(config.waitFor)
  };
  if (config.batch) {
    site.batch = config.batch;
  }
  if (config.knownFlakyPaths) {
    site.knownFlakyPaths = config.knownFlakyPaths;
  }
  return site;
};

const loadExtraSites = async (filePath: string, includeDisabled: boolean): Promise<SiteCase[]> => {
  const payload = await fsReadJson(filePath);
  if (!Array.isArray(payload)) {
    return [];
  }
  const result: SiteCase[] = [];
  for (const entry of payload) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const data = entry as Record<string, unknown>;
    if (!includeDisabled && data.enabled === false) {
      continue;
    }
    if (typeof data.id !== 'string'
      || typeof data.name !== 'string'
      || typeof data.url !== 'string'
      || typeof data.keyword !== 'string') {
      continue;
    }
    if (!data.profile || typeof data.profile !== 'object') {
      continue;
    }
    const waitForRaw = Array.isArray(data.waitFor) ? data.waitFor.filter(isSimpleCondition) : [];
    if (waitForRaw.length === 0) {
      continue;
    }
    const difficulty = data.difficulty === 'hard' ? 'hard' : 'easy';
    const batch = typeof data.batch === 'string' && data.batch.length > 0 ? data.batch : undefined;
    const knownFlakyPaths = Array.isArray(data.knownFlakyPaths)
      ? data.knownFlakyPaths.filter(isSubmitPath)
      : undefined;
    const config: SiteCaseConfig = {
      id: data.id,
      name: data.name,
      url: data.url,
      keyword: data.keyword,
      difficulty,
      profile: data.profile as SearchProfile,
      waitFor: waitForRaw
    };
    if (batch) {
      config.batch = batch;
    }
    if (knownFlakyPaths && knownFlakyPaths.length > 0) {
      config.knownFlakyPaths = knownFlakyPaths;
    }
    result.push(toSiteCase(config));
  }
  return result;
};

const main = async () => {
  const includeExtraSites = process.argv.includes('--extra-sites') || process.env.SMOKE_EXTRA_SITES === '1';
  const includeDisabled = process.argv.includes('--include-disabled') || process.env.SMOKE_INCLUDE_DISABLED === '1';
  const extraSitesFile = readArgValue('--sites-file')
    ?? process.env.SMOKE_SITES_FILE
    ?? path.resolve(process.cwd(), 'smoke-sites-cn.extra.json');
  const extraSites = includeExtraSites ? await loadExtraSites(extraSitesFile, includeDisabled) : [];
  const onlyExtraSites = process.argv.includes('--only-extra') || process.env.SMOKE_ONLY_EXTRA === '1';
  const batchFilter = readArgValue('--batch') ?? process.env.SMOKE_SITE_BATCH;
  const siteIds = readArgList('--site-ids');
  const limit = readArgNumber('--limit');
  const historyKeepDays = readArgNumber('--history-keep-days') ?? readEnvNumber('SMOKE_HISTORY_KEEP_DAYS');
  const historyKeepCount = readArgNumber('--history-keep-count') ?? readEnvNumber('SMOKE_HISTORY_KEEP_COUNT');
  const historyDeleteStaleReports = process.argv.includes('--history-delete-stale-reports')
    || process.env.SMOKE_HISTORY_DELETE_STALE_REPORTS === '1';
  const historyDeleteStaleReportsConfirm = readArgValue('--history-delete-stale-reports-confirm')
    ?? process.env.SMOKE_HISTORY_DELETE_STALE_REPORTS_CONFIRM;
  const requestedConcurrency = readArgNumber('--concurrency')
    ?? readEnvNumber('SMOKE_CONCURRENCY')
    ?? 1;
  const siteConcurrency = Math.max(1, Math.min(2, Math.floor(requestedConcurrency)));
  if (historyDeleteStaleReports && historyDeleteStaleReportsConfirm !== 'YES') {
    throw new Error('history stale report cleanup requires --history-delete-stale-reports-confirm YES');
  }
  const baselineAuditActor = readArgValue('--baseline-audit-by') ?? process.env.SMOKE_BASELINE_AUDIT_BY;
  const baselineAuditReason = readArgValue('--baseline-audit-reason') ?? process.env.SMOKE_BASELINE_AUDIT_REASON;
  let sites = onlyExtraSites ? extraSites : [...baseSites, ...extraSites];

  if (batchFilter) {
    sites = sites.filter((site) => site.batch === batchFilter);
  }
  if (siteIds.length > 0) {
    const idSet = new Set(siteIds);
    sites = sites.filter((site) => idSet.has(site.id));
  }
  if (limit !== undefined) {
    sites = sites.slice(0, limit);
  }

  if (sites.length === 0) {
    process.stdout.write('No sites to run.\n');
    return;
  }

  const browser = await connectBrowser({ launch: true, headless: true });
  let results: SiteResult[] = [];
  try {
    results = await runSites(browser, sites, siteConcurrency);
  } finally {
    await browser.close();
  }

  const totalPaths = results.reduce((sum, site) => sum + site.paths.length, 0);
  const successPaths = results.reduce((sum, site) => sum + site.paths.filter((p) => p.success).length, 0);
  const averageMs = results.reduce((sum, site) => sum + site.durationMs, 0) / Math.max(1, results.length);
  const failedPaths: FailedPathSummary[] = results.flatMap((site) =>
    site.paths
      .filter((pathResult) => !pathResult.success && pathResult.error)
      .map((pathResult) => {
        const recovery = extractRecoveryDiagnosticsFromError(pathResult.error);
        const bot = extractBotDiagnosticsFromError(pathResult.error);
        const botSignalKeywords = bot
          ? Array.from(new Set(bot.signals.map((signal) => signal.keyword)))
          : [];
        return {
          siteId: site.id,
          siteName: site.name,
          path: pathResult.path,
          errorName: pathResult.error?.name ?? 'UnknownError',
          errorCode: pathResult.error?.code,
          errorLayer: pathResult.error?.layer,
          errorBucket: classifyFailureBucket(pathResult.error),
          message: pathResult.error?.message ?? 'Unknown error',
          flaky: pathResult.flaky,
          recoveryAttempts: recovery?.attempts ?? 0,
          recoveryTotalWaitMs: recovery?.totalWaitMs ?? 0,
          recoveryStrategies: recovery?.strategiesUsed ?? [],
          botSignalCount: bot?.signalCount ?? 0,
          botSignalKeywords
        };
      })
  );
  const failureBuckets = failedPaths.reduce<Record<string, number>>((acc, item) => {
    const key = item.errorBucket;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const failureLayers = failedPaths.reduce<Record<string, number>>((acc, item) => {
    const key = item.errorLayer ?? 'unknown';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const recoveryStrategyBuckets = failedPaths.reduce<Record<string, number>>((acc, item) => {
    for (const strategyId of item.recoveryStrategies) {
      acc[strategyId] = (acc[strategyId] ?? 0) + 1;
    }
    return acc;
  }, {});
  const recoveryStats = results
    .flatMap((site) => site.paths)
    .reduce(
      (acc, pathResult) => {
        const recovery = pathResult.success
          ? asRecoveryDiagnostics(pathResult.diagnostics?.recovery)
          : extractRecoveryDiagnosticsFromError(pathResult.error);
        if (!recovery) {
          return acc;
        }
        acc.pathsWithRecovery += 1;
        acc.totalAttempts += recovery.attempts;
        acc.totalWaitMs += recovery.totalWaitMs;
        if (recovery.recovered) {
          acc.recoveredPaths += 1;
        }
        for (const strategyId of recovery.strategiesUsed) {
          acc.strategyBuckets[strategyId] = (acc.strategyBuckets[strategyId] ?? 0) + 1;
        }
        return acc;
      },
      {
        pathsWithRecovery: 0,
        recoveredPaths: 0,
        totalAttempts: 0,
        totalWaitMs: 0,
        strategyBuckets: {} as Record<string, number>
      }
    );
  const botSignalStats = results
    .flatMap((site) => site.paths.map((pathResult) => ({ siteId: site.id, pathResult })))
    .reduce(
      (acc, item) => {
        const bot = item.pathResult.success
          ? asBotDiagnostics(item.pathResult.diagnostics?.bot)
          : extractBotDiagnosticsFromError(item.pathResult.error);
        if (!bot) {
          return acc;
        }
        if (bot.suspected) {
          acc.suspectedPaths += 1;
        }
        acc.totalSignals += bot.signalCount;
        acc.sites.add(item.siteId);
        for (const signal of bot.signals) {
          acc.keywordBuckets[signal.keyword] = (acc.keywordBuckets[signal.keyword] ?? 0) + 1;
          acc.sourceBuckets[signal.source] = (acc.sourceBuckets[signal.source] ?? 0) + 1;
        }
        return acc;
      },
      {
        suspectedPaths: 0,
        totalSignals: 0,
        keywordBuckets: {} as Record<string, number>,
        sourceBuckets: {} as Record<string, number>,
        sites: new Set<string>()
      }
    );
  const complexDomRaw = results
    .flatMap((site) => site.paths)
    .reduce(
      (acc, pathResult) => {
        const complexDomFlag = resolveComplexDomFlag(pathResult);
        const bucket = complexDomFlag === true
          ? acc.complex
          : complexDomFlag === false
            ? acc.normal
            : acc.unknown;
        bucket.totalPaths += 1;
        if (pathResult.success) {
          bucket.successPaths += 1;
        }
        return acc;
      },
      {
        complex: { totalPaths: 0, successPaths: 0 },
        normal: { totalPaths: 0, successPaths: 0 },
        unknown: { totalPaths: 0, successPaths: 0 }
      }
    );
  const mixedDomRaw = results
    .flatMap((site) => site.paths)
    .reduce(
      (acc, pathResult) => {
        const mixedDomFlag = resolveMixedDomFlag(pathResult);
        if (mixedDomFlag !== true) {
          return acc;
        }
        acc.totalPaths += 1;
        if (pathResult.success) {
          acc.successPaths += 1;
        }
        return acc;
      },
      {
        totalPaths: 0,
        successPaths: 0
      }
    );
  const complexDomStats: ComplexDomStats = {
    detectionCoverage: Number(
      (
        (complexDomRaw.complex.totalPaths + complexDomRaw.normal.totalPaths)
        / Math.max(1, totalPaths)
      ).toFixed(2)
    ),
    complex: withComplexityRate(complexDomRaw.complex),
    normal: withComplexityRate(complexDomRaw.normal),
    unknown: withComplexityRate(complexDomRaw.unknown)
  };
  const mixedDomStats: MixedDomStats = {
    totalPaths: mixedDomRaw.totalPaths,
    successPaths: mixedDomRaw.successPaths,
    successRate: mixedDomRaw.totalPaths > 0
      ? Number((mixedDomRaw.successPaths / mixedDomRaw.totalPaths).toFixed(2))
      : 1
  };
  const blockedPaths = failedPaths.filter((item) => item.errorBucket === 'BOT_CHALLENGE');
  const blockedSites = Array.from(new Set(blockedPaths.map((item) => item.siteId)));
  const flakyPaths = results.flatMap((site) =>
    site.paths
      .filter((pathResult) => pathResult.flaky)
      .map((pathResult) => ({
        siteId: site.id,
        siteName: site.name,
        path: pathResult.path
      }))
  );
  const flakySuccessCount = results
    .flatMap((site) => site.paths)
    .filter((pathResult) => pathResult.flaky && pathResult.success)
    .length;
  const adjustedTotalPaths = Math.max(0, totalPaths - flakyPaths.length);
  const adjustedSuccessPaths = Math.max(0, successPaths - flakySuccessCount);
  const adjustedSuccessRate = adjustedTotalPaths > 0
    ? Number((adjustedSuccessPaths / adjustedTotalPaths).toFixed(2))
    : 1;
  const failureClusters = Object.entries(failureBuckets).map(([bucket, count]) => {
    const paths = failedPaths.filter((item) => item.errorBucket === bucket);
    const sites = Array.from(new Set(paths.map((item) => item.siteId)));
    const layerBuckets = paths.reduce<Record<string, number>>((acc, item) => {
      const key = item.errorLayer ?? 'unknown';
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
    const strategyBuckets = paths.reduce<Record<string, number>>((acc, item) => {
      for (const strategyId of item.recoveryStrategies) {
        acc[strategyId] = (acc[strategyId] ?? 0) + 1;
      }
      return acc;
    }, {});
    return {
      bucket,
      count,
      rate: Number((count / Math.max(1, totalPaths)).toFixed(2)),
      sites,
      flakyCount: paths.filter((item) => item.flaky).length,
      layerBuckets,
      strategyBuckets,
      samples: paths.slice(0, 3).map((item) => ({
        siteId: item.siteId,
        path: item.path,
        message: item.message
      }))
    };
  });

  const summary = {
    runId: runIdBase,
    generatedAt: new Date().toISOString(),
    totalSites: results.length,
    totalPaths,
    successPaths,
    successRate: Number((successPaths / Math.max(1, totalPaths)).toFixed(2)),
    adjustedTotalPaths,
    adjustedSuccessPaths,
    adjustedSuccessRate,
    blockedTotalPaths: blockedPaths.length,
    blockedSuccessPaths: 0,
    blockedSuccessRate: blockedPaths.length > 0 ? 0 : 1,
    averageSiteDurationMs: Math.round(averageMs),
    failedPaths,
    failureBuckets,
    failureLayers,
    failureClusters,
    recoveryStats,
    recoveryStrategyBuckets,
    botSignalStats: {
      suspectedPaths: botSignalStats.suspectedPaths,
      totalSignals: botSignalStats.totalSignals,
      siteCount: botSignalStats.sites.size,
      sites: Array.from(botSignalStats.sites),
      keywordBuckets: botSignalStats.keywordBuckets,
      sourceBuckets: botSignalStats.sourceBuckets
    },
    complexDomStats,
    mixedDomStats,
    blockedSites,
    flakyPaths,
    results
  };

  const outputPath = path.join(outputDir, `${runIdBase}.report.json`);
  await fsWriteJson(outputPath, summary);
  const failedSites = results
    .filter((site) => site.paths.some((pathResult) => !pathResult.success))
    .map((site) => site.id);
  const historyEntry = {
    runId: summary.runId,
    generatedAt: summary.generatedAt,
    totalSites: summary.totalSites,
    totalPaths: summary.totalPaths,
    successPaths: summary.successPaths,
    successRate: summary.successRate,
    adjustedTotalPaths: summary.adjustedTotalPaths,
    adjustedSuccessPaths: summary.adjustedSuccessPaths,
    adjustedSuccessRate: summary.adjustedSuccessRate,
    blockedTotalPaths: summary.blockedTotalPaths,
    blockedSuccessPaths: summary.blockedSuccessPaths,
    blockedSuccessRate: summary.blockedSuccessRate,
    averageSiteDurationMs: summary.averageSiteDurationMs,
    failedSites,
    failureBuckets: summary.failureBuckets,
    failureLayers: summary.failureLayers,
    recoveryStats: summary.recoveryStats,
    recoveryStrategyBuckets: summary.recoveryStrategyBuckets,
    botSignalStats: summary.botSignalStats,
    complexDomStats: summary.complexDomStats,
    mixedDomStats: summary.mixedDomStats,
    failedPaths: summary.failedPaths,
    flakyPaths: summary.flakyPaths,
    blockedSites: summary.blockedSites,
    reportPath: outputPath
  };
  const baselinePath = path.join(outputDir, 'smoke-baseline.json');
  const baselineAuditPath = path.join(outputDir, 'smoke-baseline-audit.json');
  const historyPath = path.join(outputDir, 'smoke-history.json');
  const historyRetentionPath = path.join(outputDir, 'smoke-history-retention.json');
  const latestPath = path.join(outputDir, 'smoke-latest.json');

  const historyPayload = await fsReadJson(historyPath);
  const historyDraft = Array.isArray(historyPayload) ? historyPayload as Array<typeof historyEntry> : [];
  historyDraft.push(historyEntry);
  const historyRetentionOptions: { keepDays?: number; keepCount?: number } = {};
  if (historyKeepDays !== undefined) {
    historyRetentionOptions.keepDays = historyKeepDays;
  }
  if (historyKeepCount !== undefined) {
    historyRetentionOptions.keepCount = historyKeepCount;
  }
  const historyRetention = pruneSmokeHistory(historyDraft, historyRetentionOptions);
  let historyCleanup = {
    requestedCount: 0,
    removedPaths: [] as string[],
    missingPaths: [] as string[],
    failed: [] as Array<{ path: string; error: string }>
  };
  if (historyDeleteStaleReports) {
    historyCleanup = await cleanupStaleReportFiles(historyRetention.staleReportPaths);
  }
  const history = historyRetention.kept;
  if (historyRetention.summary.removedCount > 0) {
    process.stdout.write(
      `History retention applied: removed=${historyRetention.summary.removedCount}, kept=${historyRetention.summary.keptCount}\n`
    );
  }
  if (historyDeleteStaleReports) {
    process.stdout.write(
      `History stale report cleanup: removed=${historyCleanup.removedPaths.length}, `
      + `missing=${historyCleanup.missingPaths.length}, failed=${historyCleanup.failed.length}\n`
    );
  }

  const baselinePayload = await fsReadJson(baselinePath);
  const baselineEntry = baselinePayload && typeof baselinePayload === 'object' && !Array.isArray(baselinePayload)
    ? baselinePayload as typeof historyEntry
    : null;
  const updateBaselineByEnv = process.env.SMOKE_UPDATE_BASELINE === '1';
  const updateBaselineByCli = process.argv.includes('--update-baseline');
  const shouldUpdateBaseline = updateBaselineByEnv
    || updateBaselineByCli
    || !baselineEntry;
  const persistedBaseline = shouldUpdateBaseline ? historyEntry : baselineEntry;
  const baselineUpdateSource: BaselineAuditSource = !baselineEntry
    ? 'bootstrap'
    : updateBaselineByCli
      ? 'cli'
      : 'env';

  const compare = persistedBaseline
    ? {
        baseline: persistedBaseline,
        latest: historyEntry,
        delta: {
          successRate: Number((historyEntry.successRate - persistedBaseline.successRate).toFixed(2)),
          adjustedSuccessRate: Number((historyEntry.adjustedSuccessRate - persistedBaseline.adjustedSuccessRate).toFixed(2)),
          blockedSuccessRate: Number((historyEntry.blockedSuccessRate - (persistedBaseline.blockedSuccessRate ?? 0)).toFixed(2)),
          averageSiteDurationMs: historyEntry.averageSiteDurationMs - persistedBaseline.averageSiteDurationMs,
          successPaths: historyEntry.successPaths - persistedBaseline.successPaths,
          failedSitesAdded: historyEntry.failedSites.filter((site) => !persistedBaseline.failedSites.includes(site)),
          failedSitesRecovered: persistedBaseline.failedSites.filter((site) => !historyEntry.failedSites.includes(site))
        }
      }
    : {
        baseline: historyEntry,
        latest: historyEntry,
        delta: {
          successRate: 0,
          adjustedSuccessRate: 0,
          blockedSuccessRate: 0,
          averageSiteDurationMs: 0,
          successPaths: 0,
          failedSitesAdded: [] as string[],
          failedSitesRecovered: [] as string[]
        }
      };

  const bucketSeries = history.reduce<Record<string, Array<{ runId: string; generatedAt: string; count: number }>>>(
    (acc, entry) => {
      const buckets = entry.failureBuckets ?? {};
      for (const [bucket, count] of Object.entries(buckets)) {
        const series = acc[bucket] ?? [];
        series.push({ runId: entry.runId, generatedAt: entry.generatedAt, count });
        acc[bucket] = series;
      }
      return acc;
    },
    {}
  );
  const bucketTotals = history.reduce<Record<string, number>>((acc, entry) => {
    const buckets = entry.failureBuckets ?? {};
    for (const [bucket, count] of Object.entries(buckets)) {
      acc[bucket] = (acc[bucket] ?? 0) + count;
    }
    return acc;
  }, {});
  const layerSeries = history.reduce<Record<string, Array<{ runId: string; generatedAt: string; count: number }>>>(
    (acc, entry) => {
      const layers = entry.failureLayers ?? {};
      for (const [layer, count] of Object.entries(layers)) {
        const series = acc[layer] ?? [];
        series.push({ runId: entry.runId, generatedAt: entry.generatedAt, count });
        acc[layer] = series;
      }
      return acc;
    },
    {}
  );
  const layerTotals = history.reduce<Record<string, number>>((acc, entry) => {
    const layers = entry.failureLayers ?? {};
    for (const [layer, count] of Object.entries(layers)) {
      acc[layer] = (acc[layer] ?? 0) + count;
    }
    return acc;
  }, {});
  const strategySeries = history.reduce<Record<string, Array<{ runId: string; generatedAt: string; count: number }>>>(
    (acc, entry) => {
      const strategies = entry.recoveryStrategyBuckets ?? {};
      for (const [strategyId, count] of Object.entries(strategies)) {
        const series = acc[strategyId] ?? [];
        series.push({ runId: entry.runId, generatedAt: entry.generatedAt, count });
        acc[strategyId] = series;
      }
      return acc;
    },
    {}
  );
  const strategyTotals = history.reduce<Record<string, number>>((acc, entry) => {
    const strategies = entry.recoveryStrategyBuckets ?? {};
    for (const [strategyId, count] of Object.entries(strategies)) {
      acc[strategyId] = (acc[strategyId] ?? 0) + count;
    }
    return acc;
  }, {});
  const botKeywordSeries = history.reduce<Record<string, Array<{ runId: string; generatedAt: string; count: number }>>>(
    (acc, entry) => {
      const buckets = entry.botSignalStats?.keywordBuckets ?? {};
      for (const [keyword, count] of Object.entries(buckets)) {
        const series = acc[keyword] ?? [];
        series.push({ runId: entry.runId, generatedAt: entry.generatedAt, count });
        acc[keyword] = series;
      }
      return acc;
    },
    {}
  );
  const botKeywordTotals = history.reduce<Record<string, number>>((acc, entry) => {
    const buckets = entry.botSignalStats?.keywordBuckets ?? {};
    for (const [keyword, count] of Object.entries(buckets)) {
      acc[keyword] = (acc[keyword] ?? 0) + count;
    }
    return acc;
  }, {});
  const botSourceTotals = history.reduce<Record<string, number>>((acc, entry) => {
    const buckets = entry.botSignalStats?.sourceBuckets ?? {};
    for (const [source, count] of Object.entries(buckets)) {
      acc[source] = (acc[source] ?? 0) + count;
    }
    return acc;
  }, {});
  const latestEntry = historyEntry;
  const previousEntry = history.length > 1 ? history[history.length - 2] : null;
  const hotBucketMinCount = 2;
  const hotBucketMinRate = 0.2;
  const latestBucketRates = Object.entries(latestEntry.failureBuckets ?? {}).map(([bucket, count]) => ({
    bucket,
    count,
    rate: Number((count / Math.max(1, latestEntry.totalPaths)).toFixed(2))
  }));
  const hotBuckets = latestBucketRates
    .filter((item) => item.count >= hotBucketMinCount || item.rate >= hotBucketMinRate)
    .sort((a, b) => b.count - a.count);
  const risingBuckets = previousEntry
    ? latestBucketRates
      .map((item) => {
        const prevCount = previousEntry.failureBuckets?.[item.bucket] ?? 0;
        return {
          bucket: item.bucket,
          prevCount,
          currentCount: item.count,
          delta: item.count - prevCount
        };
      })
      .filter((item) => item.delta > 0)
      .sort((a, b) => b.delta - a.delta)
    : [];
  const latestLayerRanks = Object.entries(latestEntry.failureLayers ?? {})
    .map(([layer, count]) => ({ layer, count }))
    .sort((a, b) => b.count - a.count);
  const latestStrategyRanks = Object.entries(latestEntry.recoveryStrategyBuckets ?? {})
    .map(([strategyId, count]) => ({ strategyId, count }))
    .sort((a, b) => b.count - a.count);
  const latestBotKeywordRanks = Object.entries(latestEntry.botSignalStats?.keywordBuckets ?? {})
    .map(([keyword, count]) => ({ keyword, count }))
    .sort((a, b) => b.count - a.count);
  const trendRuns = history.map((entry) => ({
    runId: entry.runId,
    generatedAt: entry.generatedAt,
    totalPaths: entry.totalPaths,
    successPaths: entry.successPaths,
    successRate: entry.successRate,
    adjustedSuccessRate: entry.adjustedSuccessRate,
    blockedSuccessRate: entry.blockedSuccessRate ?? 0,
    averageSiteDurationMs: entry.averageSiteDurationMs,
    failedSitesCount: entry.failedSites.length,
    blockedSitesCount: entry.blockedSites?.length ?? 0,
    recoveryPathsWithAttempts: entry.recoveryStats?.pathsWithRecovery ?? 0,
    recoveryTotalAttempts: entry.recoveryStats?.totalAttempts ?? 0,
    botSuspectedPaths: entry.botSignalStats?.suspectedPaths ?? 0,
    botTotalSignals: entry.botSignalStats?.totalSignals ?? 0,
    complexDomPathCount: entry.complexDomStats?.complex.totalPaths ?? 0,
    complexDomSuccessRate: entry.complexDomStats?.complex.successRate ?? 1,
    mixedDomPathCount: entry.mixedDomStats?.totalPaths ?? 0,
    mixedDomSuccessRate: entry.mixedDomStats?.successRate ?? 1,
    normalDomPathCount: entry.complexDomStats?.normal.totalPaths ?? 0,
    normalDomSuccessRate: entry.complexDomStats?.normal.successRate ?? 1,
    unknownDomPathCount: entry.complexDomStats?.unknown.totalPaths ?? 0,
    domDetectionCoverage: entry.complexDomStats?.detectionCoverage ?? 0
  }));
  const complexDomInsights = buildComplexDomTrendInsights(
    trendRuns.map((run) => ({
      runId: run.runId,
      generatedAt: run.generatedAt,
      complexDomPathCount: run.complexDomPathCount,
      complexDomSuccessRate: run.complexDomSuccessRate,
      domDetectionCoverage: run.domDetectionCoverage,
      mixedDomPathCount: run.mixedDomPathCount,
      mixedDomSuccessRate: run.mixedDomSuccessRate
    }))
  );
  const trend = {
    generatedAt: summary.generatedAt,
    runs: trendRuns,
    bucketTotals,
    bucketSeries,
    layerTotals,
    layerSeries,
    strategyTotals,
    strategySeries,
    botKeywordTotals,
    botKeywordSeries,
    botSourceTotals,
    insights: {
      thresholds: {
        hotBucketMinCount,
        hotBucketMinRate
      },
      hotBuckets,
      risingBuckets,
      latestLayers: latestLayerRanks.slice(0, 3),
      latestStrategies: latestStrategyRanks.slice(0, 3),
      latestBotKeywords: latestBotKeywordRanks.slice(0, 3),
      complexDom: complexDomInsights,
      latest: {
        successRate: latestEntry.successRate,
        adjustedSuccessRate: latestEntry.adjustedSuccessRate,
        failedSitesCount: latestEntry.failedSites.length,
        recoveryPathsWithAttempts: latestEntry.recoveryStats?.pathsWithRecovery ?? 0,
        recoveryTotalAttempts: latestEntry.recoveryStats?.totalAttempts ?? 0,
        botSuspectedPaths: latestEntry.botSignalStats?.suspectedPaths ?? 0,
        botTotalSignals: latestEntry.botSignalStats?.totalSignals ?? 0,
        complexDomPathCount: latestEntry.complexDomStats?.complex.totalPaths ?? 0,
        complexDomSuccessRate: latestEntry.complexDomStats?.complex.successRate ?? 1,
        mixedDomPathCount: latestEntry.mixedDomStats?.totalPaths ?? 0,
        mixedDomSuccessRate: latestEntry.mixedDomStats?.successRate ?? 1,
        normalDomPathCount: latestEntry.complexDomStats?.normal.totalPaths ?? 0,
        normalDomSuccessRate: latestEntry.complexDomStats?.normal.successRate ?? 1,
        unknownDomPathCount: latestEntry.complexDomStats?.unknown.totalPaths ?? 0,
        domDetectionCoverage: latestEntry.complexDomStats?.detectionCoverage ?? 0
      }
    }
  };

  await fsWriteJson(baselinePath, persistedBaseline ?? historyEntry);
  if (shouldUpdateBaseline) {
    const baselineAuditPayload = await fsReadJson(baselineAuditPath);
    const baselineAudits = Array.isArray(baselineAuditPayload)
      ? baselineAuditPayload as ReturnType<typeof buildBaselineAuditEntry>[]
      : [];
    const auditInput: Parameters<typeof buildBaselineAuditEntry>[0] = {
      source: baselineUpdateSource,
      baselinePath,
      to: {
        runId: historyEntry.runId,
        generatedAt: historyEntry.generatedAt,
        successRate: historyEntry.successRate,
        adjustedSuccessRate: historyEntry.adjustedSuccessRate,
        blockedSuccessRate: historyEntry.blockedSuccessRate
      }
    };
    if (baselineEntry) {
      auditInput.from = {
        runId: baselineEntry.runId,
        generatedAt: baselineEntry.generatedAt,
        successRate: baselineEntry.successRate,
        adjustedSuccessRate: baselineEntry.adjustedSuccessRate,
        blockedSuccessRate: baselineEntry.blockedSuccessRate
      };
    }
    if (baselineAuditActor) {
      auditInput.actor = baselineAuditActor;
    }
    if (baselineAuditReason) {
      auditInput.reason = baselineAuditReason;
    }
    const auditEntry = buildBaselineAuditEntry(auditInput);
    baselineAudits.push(auditEntry);
    await fsWriteJson(baselineAuditPath, baselineAudits);
  }
  await fsWriteJson(latestPath, summary);
  await fsWriteJson(historyPath, history);
  await fsWriteJson(historyRetentionPath, {
    generatedAt: summary.generatedAt,
    summary: historyRetention.summary,
    staleReportPaths: historyRetention.staleReportPaths,
    cleanup: {
      enabled: historyDeleteStaleReports,
      requestedCount: historyCleanup.requestedCount,
      removedPaths: historyCleanup.removedPaths,
      missingPaths: historyCleanup.missingPaths,
      failed: historyCleanup.failed
    }
  });
  await fsWriteJson(path.join(outputDir, 'smoke-compare.json'), compare);
  await fsWriteJson(path.join(outputDir, 'smoke-trend.json'), trend);
  process.stdout.write(`Report saved: ${outputPath}\n`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
