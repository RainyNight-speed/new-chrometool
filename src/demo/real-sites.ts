import path from 'node:path';
import { connectBrowser } from '../cdp/browser-connector';
import { TraceRecorder } from '../trace/trace-recorder';
import { safeFill } from '../action/safe-fill';
import { safePress } from '../action/safe-press';
import { runLoginFlow } from '../flows/login-flow';
import { waitForState } from '../state/wait-for-state';
import { isAutomationError } from '../shared/errors';
import { getFailureLayer } from '../shared/error-layer';
import type { NetworkObserver } from '../cdp/network-observer';
import type { PageSession } from '../cdp/page-session';

type Difficulty = 'easy' | 'hard';

interface SiteCase {
  name: string;
  url: string;
  scenario: 'login' | 'search';
  difficulty: Difficulty;
  run: (page: PageSession, context: RunContext) => Promise<void>;
}

interface RunContext {
  trace: TraceRecorder;
  networkObserver?: NetworkObserver;
}

interface SiteResult {
  name: string;
  url: string;
  scenario: string;
  difficulty: Difficulty;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  success: boolean;
  error?: { name: string; message: string; code?: string; layer?: string; details?: unknown };
  trace: { runId: string; outputDir: string; tracePath: string; reportPath: string };
  network?: { total: number; failed: number } | undefined;
  notes?: string;
}

const outputDir = path.resolve(process.cwd(), 'output', 'real-sites');
const runIdBase = `real-sites-${Date.now()}`;

const runCase = async (site: SiteCase): Promise<SiteResult> => {
  const runId = `${runIdBase}-${site.name.replace(/\s+/g, '-').toLowerCase()}`;
  const trace = new TraceRecorder({ outputDir, runId, debug: site.difficulty === 'hard' });
  const browser = await connectBrowser({ launch: true, headless: true });
  const startedAt = new Date();
  let networkObserver: NetworkObserver | undefined;
  let page: PageSession | undefined;

  try {
    page = await browser.openPage(site.url);
    trace.setPageId(page.targetId);
    await page.navigate(site.url);
    networkObserver = page.createNetworkObserver();
    await networkObserver.start();

    await site.run(page, { trace, networkObserver });
    await trace.flush();

    const endedAt = new Date();
    const networkSummary = networkObserver.getSummary();
    return {
      name: site.name,
      url: site.url,
      scenario: site.scenario,
      difficulty: site.difficulty,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMs: endedAt.getTime() - startedAt.getTime(),
      success: true,
      trace: {
        runId: trace.getRunId(),
        outputDir: trace.getOutputDir(),
        tracePath: path.join(trace.getOutputDir(), `${trace.getRunId()}.trace.jsonl`),
        reportPath: path.join(trace.getOutputDir(), `${trace.getRunId()}.report.json`)
      },
      network: networkSummary
    };
  } catch (error) {
    const endedAt = new Date();
    await trace.flush();
    const serialized = isAutomationError(error)
      ? {
          name: error.name,
          message: error.message,
          code: error.code,
          layer: getFailureLayer(error),
          details: error.details
        }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : { name: 'UnknownError', message: String(error) };

    const networkSummary = networkObserver ? networkObserver.getSummary() : undefined;
    return {
      name: site.name,
      url: site.url,
      scenario: site.scenario,
      difficulty: site.difficulty,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMs: endedAt.getTime() - startedAt.getTime(),
      success: false,
      error: serialized,
      trace: {
        runId: trace.getRunId(),
        outputDir: trace.getOutputDir(),
        tracePath: path.join(trace.getOutputDir(), `${trace.getRunId()}.trace.jsonl`),
        reportPath: path.join(trace.getOutputDir(), `${trace.getRunId()}.report.json`)
      },
      network: networkSummary
    };
  } finally {
    if (page) {
      try {
        await page.close();
      } catch (closeError) {
        void closeError;
      }
    }
    await browser.close();
  }
};

const sites: SiteCase[] = [
  {
    name: 'SauceDemo Login',
    url: 'https://www.saucedemo.com/',
    scenario: 'login',
    difficulty: 'easy',
    run: async (page, context) => {
      await waitForState(page, { kind: 'element', target: { placeholder: 'Username' } }, { timeoutMs: 15000 });
      await runLoginFlow(page, {
        trace: context.trace,
        networkObserver: context.networkObserver,
        username: { target: { placeholder: 'Username' }, value: 'standard_user' },
        password: { target: { placeholder: 'Password' }, value: 'secret_sauce' },
        submit: { text: 'Login', role: 'button' },
        success: { kind: 'url', url: 'inventory' }
      });
    }
  },
  {
    name: 'Baidu Search',
    url: 'https://www.baidu.com/',
    scenario: 'search',
    difficulty: 'easy',
    run: async (page, context) => {
      await safeFill(page, { selector: '#kw' }, 'openai', {
        trace: context.trace,
        networkObserver: context.networkObserver
      });
      await safePress(page, 'Enter', {
        trace: context.trace,
        networkObserver: context.networkObserver,
        waitFor: { kind: 'url', url: 'wd=' }
      });
    }
  },
  {
    name: 'JD Search',
    url: 'https://www.jd.com/',
    scenario: 'search',
    difficulty: 'hard',
    run: async (page, context) => {
      await safeFill(page, { placeholder: '请输入关键词' }, '耳机', {
        trace: context.trace,
        networkObserver: context.networkObserver
      });
      await safePress(page, 'Enter', {
        trace: context.trace,
        networkObserver: context.networkObserver,
        waitFor: { kind: 'url', url: 'Search' }
      });
    }
  }
];

const main = async () => {
  const results: SiteResult[] = [];
  for (const site of sites) {
    results.push(await runCase(site));
  }

  const total = results.length;
  const success = results.filter((item) => item.success).length;
  const averageMs = results.reduce((sum, item) => sum + item.durationMs, 0) / Math.max(1, total);

  const summary = {
    runId: runIdBase,
    generatedAt: new Date().toISOString(),
    total,
    success,
    successRate: Number((success / Math.max(1, total)).toFixed(2)),
    averageDurationMs: Math.round(averageMs),
    results
  };

  const outputPath = path.join(outputDir, `${runIdBase}.report.json`);
  await fsWriteJson(outputPath, summary);
  process.stdout.write(`Report saved: ${outputPath}\n`);
};

const fsWriteJson = async (filePath: string, payload: unknown) => {
  const fs = await import('node:fs/promises');
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2), 'utf8');
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
