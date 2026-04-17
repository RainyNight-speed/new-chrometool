import path from 'node:path';
import { connectBrowser } from '../cdp/browser-connector';
import { TraceRecorder } from '../trace/trace-recorder';
import { runSearchFlow } from '../flows/search-flow';
import { runLoginFlow } from '../flows/login-flow';
import { runFormSubmission } from '../flows/form-submission-flow';
import { safeFill } from '../action/safe-fill';
import { safeUpload } from '../action/safe-upload';
import { waitForState } from '../state/wait-for-state';
import type { SearchFlowInput, SearchFlowResult } from '../flows/types';
import type { NetworkObserver } from '../cdp/network-observer';
import type { PageSession } from '../cdp/page-session';
import type { StateCondition } from '../state/types';
import type { TargetDescriptor } from '../locator/types';
import { isAutomationError } from '../shared/errors';
import { getFailureLayer } from '../shared/error-layer';

type CaseKind = 'search' | 'login' | 'form' | 'upload' | 'iframe' | 'media';

interface RunContext {
  trace: TraceRecorder;
  networkObserver?: NetworkObserver;
}

interface CaseResult {
  id: string;
  name: string;
  kind: CaseKind;
  url: string;
  success: boolean;
  durationMs: number;
  details?: Record<string, unknown> | undefined;
  error?: { name: string; message: string; code?: string; layer?: string; details?: unknown };
  trace: { runId: string; outputDir: string; tracePath: string; reportPath: string };
  network?: { total: number; failed: number } | undefined;
}

interface SiteCase {
  id: string;
  name: string;
  kind: CaseKind;
  url: string;
  run: (page: PageSession, context: RunContext) => Promise<Record<string, unknown> | void>;
}

const outputDir = path.resolve(process.cwd(), 'output', 'real-sites-full');
const runIdBase = `real-sites-full-${Date.now()}`;

const buildTrace = (caseId: string) => {
  return new TraceRecorder({ outputDir, runId: `${runIdBase}-${caseId}`, debug: false });
};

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

const waitForFrameSelector = async (page: PageSession, selector: string, timeoutMs = 8000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = await page.evaluate<boolean>(`(() => {
      const frame = document.getElementById('iframeResult');
      const doc = frame && frame.contentDocument;
      return Boolean(doc && doc.querySelector(${JSON.stringify(selector)}));
    })()`);
    if (found) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
};

const waitForFrameValue = async (page: PageSession, selector: string, timeoutMs = 4000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await page.evaluate<string>(`(() => {
      const frame = document.getElementById('iframeResult');
      const doc = frame && frame.contentDocument;
      const el = doc ? doc.querySelector(${JSON.stringify(selector)}) : null;
      return el && 'value' in el ? el.value : '';
    })()`);
    if (value) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return '';
};

const runCase = async (site: SiteCase): Promise<CaseResult> => {
  const trace = buildTrace(site.id);
  const browser = await connectBrowser({ launch: true, headless: true });
  const startedAt = Date.now();
  let networkObserver: NetworkObserver | undefined;

  try {
    const page = await browser.openPage(site.url);
    trace.setPageId(page.targetId);
    await page.navigate(site.url);
    networkObserver = page.createNetworkObserver();
    await networkObserver.start();

    const details = await site.run(page, { trace, networkObserver });

    await page.close();
    await trace.flush();

    return {
      id: site.id,
      name: site.name,
      kind: site.kind,
      url: site.url,
      success: true,
      durationMs: Date.now() - startedAt,
      details: details ?? undefined,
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
      id: site.id,
      name: site.name,
      kind: site.kind,
      url: site.url,
      success: false,
      durationMs: Date.now() - startedAt,
      details: undefined,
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
    await browser.close();
  }
};

const anyCondition = (conditions: StateCondition[]): StateCondition => ({ kind: 'any', conditions });

const readiness = { includeNetworkCheck: false };

const searchCases: SiteCase[] = [
  {
    id: 'search-runoob-press',
    name: 'Runoob search (press)',
    kind: 'search',
    url: 'https://www.runoob.com/',
    run: async (page, context) => {
      const flowInput: SearchFlowInput = {
        query: { value: 'TypeScript' },
        submitMode: 'pressEnter',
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
        ],
        success: anyCondition([
          { kind: 'url', url: 'TypeScript' },
          { kind: 'title', title: 'TypeScript' },
          { kind: 'text', text: 'TypeScript' }
        ]),
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      };
      const result: SearchFlowResult = await runSearchFlow(page, flowInput);
      return { flow: result };
    }
  },
  {
    id: 'search-mdn-auto',
    name: 'MDN zh-CN search (auto)',
    kind: 'search',
    url: 'https://developer.mozilla.org/zh-CN/',
    run: async (page, context) => {
      const flowInput: SearchFlowInput = {
        query: { value: 'fetch' },
        submitMode: 'auto',
        openSearch: [
          { text: 'Search the site', role: 'button' },
          { text: '搜索', role: 'button' },
          { text: 'Search', role: 'button' }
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
        ],
        success: anyCondition([
          { kind: 'url', url: 'search' },
          { kind: 'url', url: 'fetch' },
          { kind: 'title', title: 'fetch' },
          { kind: 'text', text: 'fetch' }
        ]),
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      };
      const result: SearchFlowResult = await runSearchFlow(page, flowInput);
      return { flow: result };
    }
  },
  {
    id: 'search-vue-press',
    name: 'Vue zh-CN search (press)',
    kind: 'search',
    url: 'https://cn.vuejs.org/',
    run: async (page, context) => {
      const flowInput: SearchFlowInput = {
        query: { value: 'watch' },
        submitMode: 'pressEnter',
        openSearch: [
          { selector: '.DocSearch-Button' },
          { text: '搜索', role: 'button' },
          { text: 'Search', role: 'button' }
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
        ],
        success: anyCondition([
          { kind: 'text', text: 'watch' },
          { kind: 'url', url: 'watch' },
          { kind: 'title', title: 'watch' }
        ]),
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      };
      const result: SearchFlowResult = await runSearchFlow(page, flowInput);
      return { flow: result };
    }
  }
];

const siteCases: SiteCase[] = [
  ...searchCases,
  {
    id: 'login-practice',
    name: 'PracticeTestAutomation login',
    kind: 'login',
    url: 'https://practicetestautomation.com/practice-test-login/',
    run: async (page, context) => {
      await runLoginFlow(page, {
        username: { target: { label: 'Username' }, value: 'student' },
        password: { target: { label: 'Password' }, value: 'Password123' },
        submit: { text: 'Submit', role: 'button' },
        success: anyCondition([
          { kind: 'url', url: 'logged-in-successfully' },
          { kind: 'text', text: 'Congratulations' },
          { kind: 'text', text: 'successfully logged in' }
        ]),
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      });
      return { username: 'student' };
    }
  },
  {
    id: 'form-httpbin',
    name: 'Httpbin form submit',
    kind: 'form',
    url: 'https://httpbin.org/forms/post',
    run: async (page, context) => {
      await runFormSubmission(page, {
        fields: [
          { kind: 'fill', target: { label: 'Customer name' }, value: 'Jane Doe' },
          { kind: 'fill', target: { label: 'Telephone' }, value: '13800138000' },
          { kind: 'fill', target: { label: 'E-mail address' }, value: 'demo@example.com' },
          { kind: 'fill', target: { label: 'Preferred delivery time' }, value: '12:30' },
          { kind: 'fill', target: { label: 'Delivery instructions' }, value: 'Test order, please ignore.' }
        ],
        submit: { text: 'Submit order', role: 'button' },
        success: { kind: 'url', url: '/post' },
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      });
      return { submitted: true };
    }
  },
  {
    id: 'upload-filebin',
    name: 'Filebin file upload',
    kind: 'upload',
    url: 'https://filebin.net/',
    run: async (page, context) => {
      const uploadPath = path.resolve(process.cwd(), 'tests/fixtures/pages/upload.txt');
      const target: TargetDescriptor = { selector: '#fileField' };
      await safeUpload(page, target, [uploadPath], {
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      });
      const fileName = await page.evaluate<string>(`(() => {
        const input = document.getElementById('fileField');
        return input && input.files && input.files.length ? input.files[0].name : '';
      })()`);
      if (!fileName) {
        throw new Error('File input was not populated');
      }
      return { fileName };
    }
  },
  {
    id: 'iframe-fill-w3schools',
    name: 'W3Schools iframe input fill',
    kind: 'iframe',
    url: 'https://www.w3schools.com/html/tryit.asp?filename=tryhtml_input_text',
    run: async (page, context) => {
      const ready = await waitForFrameSelector(page, '#fname');
      if (!ready) {
        throw new Error('Input iframe was not ready');
      }
      await safeFill(page, { label: 'First name' }, 'Jane', {
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      });
      await safeFill(page, { label: 'Last name' }, 'Doe', {
        trace: context.trace,
        networkObserver: context.networkObserver,
        readiness
      });
      const firstName = await waitForFrameValue(page, '#fname');
      const lastName = await waitForFrameValue(page, '#lname');
      if (!firstName || !lastName) {
        throw new Error('Iframe inputs were not populated');
      }
      return { firstName, lastName };
    }
  },
  {
    id: 'media-w3schools',
    name: 'W3Schools video ready',
    kind: 'media',
    url: 'https://www.w3schools.com/html/tryit.asp?filename=tryhtml5_video',
    run: async (page, context) => {
      const ready = await waitForFrameSelector(page, 'video');
      if (!ready) {
        throw new Error('Video iframe was not ready');
      }
      await page.evaluate(`(() => {
        const frame = document.getElementById('iframeResult');
        const doc = frame && frame.contentDocument;
        if (!doc) return;
        const video = doc.querySelector('video');
        if (!video) return;
        try {
          video.load();
          const playResult = video.play();
          if (playResult && typeof playResult.catch === 'function') {
            playResult.catch(() => undefined);
          }
        } catch {
          // ignore
        }
      })()`);

      const media = await waitForState(
        page,
        { kind: 'media', state: 'ready', minProgressSeconds: 0 },
        { timeoutMs: 6000, intervalMs: 200, networkObserver: context.networkObserver }
      );
      if (!media.ok) {
        throw new Error('Media readiness not observed');
      }
      return { mediaReady: true };
    }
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

const main = async () => {
  const results: CaseResult[] = [];
  for (const site of siteCases) {
    results.push(await runCase(site));
  }

  const totalCases = results.length;
  const successCases = results.filter((result) => result.success).length;
  const averageMs = results.reduce((sum, site) => sum + site.durationMs, 0) / Math.max(1, results.length);
  const failedCases = results.filter((result) => !result.success && result.error).map((result) => ({
    id: result.id,
    name: result.name,
    kind: result.kind,
    errorName: result.error?.name ?? 'UnknownError',
    errorCode: result.error?.code,
    message: result.error?.message ?? 'Unknown error'
  }));
  const failureBuckets = failedCases.reduce<Record<string, number>>((acc, item) => {
    const key = item.errorCode ?? item.errorName;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const summary = {
    runId: runIdBase,
    generatedAt: new Date().toISOString(),
    totalCases,
    successCases,
    successRate: Number((successCases / Math.max(1, totalCases)).toFixed(2)),
    averageCaseDurationMs: Math.round(averageMs),
    failedCases,
    failureBuckets,
    results
  };

  const outputPath = path.join(outputDir, `${runIdBase}.report.json`);
  await fsWriteJson(outputPath, summary);

  const historyPath = path.join(outputDir, 'smoke-history.json');
  const latestPath = path.join(outputDir, 'smoke-latest.json');
  const baselinePath = path.join(outputDir, 'smoke-baseline.json');

  const historyPayload = await fsReadJson(historyPath);
  const history = Array.isArray(historyPayload) ? historyPayload : [];
  history.push({
    runId: summary.runId,
    generatedAt: summary.generatedAt,
    totalCases: summary.totalCases,
    successCases: summary.successCases,
    successRate: summary.successRate,
    averageCaseDurationMs: summary.averageCaseDurationMs,
    failureBuckets: summary.failureBuckets,
    failedCases: summary.failedCases,
    reportPath: outputPath
  });

  const baselinePayload = await fsReadJson(baselinePath);
  if (!baselinePayload) {
    await fsWriteJson(baselinePath, history[history.length - 1]);
  }
  await fsWriteJson(latestPath, summary);
  await fsWriteJson(historyPath, history);

  process.stdout.write(`Report saved: ${outputPath}\n`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
