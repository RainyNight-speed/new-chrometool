import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { connectBrowser } from '../../src/cdp/browser-connector';
import { runSearchFlow } from '../../src/flows/search-flow';
import { TraceRecorder } from '../../src/trace/trace-recorder';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

describe('mixed DOM search regression', () => {
  it(
    'passes search flow on iframe + shadow DOM mixed fixture',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const fixtureUrl = toFileUrl(path.join(baseDir, 'iframe-shadow-search.html'));
      const trace = new TraceRecorder({ enabled: false });
      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(fixtureUrl);
        await page.navigate(fixtureUrl);

        const result = await runSearchFlow(page, {
          trace,
          query: { value: 'delta' },
          inputTargets: [{ label: 'Deep Search' }],
          submitTargets: [{ text: 'Search', role: 'button' }],
          submitMode: 'click',
          success: { kind: 'text', text: 'Result for delta' }
        });

        expect(result.snapshot?.inputCandidateCount ?? 0).toBeGreaterThan(0);
        expect(result.diagnostics?.environment.hasIframe).toBe(true);
        expect(result.diagnostics?.environment.hasShadowDom).toBe(true);
        expect(result.diagnostics?.environment.hasComplexDom).toBe(true);

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );
});
