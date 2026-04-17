import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { connectBrowser } from '../../src/cdp/browser-connector';
import { runLoginFlow } from '../../src/flows/login-flow';
import { runSearchFlow } from '../../src/flows/search-flow';
import { runFormSubmission } from '../../src/flows/form-submission-flow';
import { TraceRecorder } from '../../src/trace/trace-recorder';
import { ErrorCodes } from '../../src/shared/error-codes';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

describe('flows integration', () => {
  it(
    'runs login/search/form flows against fixtures',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const loginUrl = toFileUrl(path.join(baseDir, 'login.html'));
      const searchUrl = toFileUrl(path.join(baseDir, 'search.html'));
      const searchPanelUrl = toFileUrl(path.join(baseDir, 'search-panel.html'));
      const formUrl = toFileUrl(path.join(baseDir, 'form.html'));
      const componentFormUrl = toFileUrl(path.join(baseDir, 'form-component-select.html'));
      const trace = new TraceRecorder({ enabled: false });

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const loginPage = await browser.openPage(loginUrl);
        await loginPage.navigate(loginUrl);
        await runLoginFlow(loginPage, {
          trace,
          username: { target: { label: 'Email' }, value: 'demo@example.com' },
          password: { target: { label: 'Password' }, value: 'password' },
          submit: { text: 'Log in', role: 'button' },
          success: { kind: 'text', text: 'Logged in' }
        });
        await loginPage.close();

        const searchPage = await browser.openPage(searchUrl);
        await searchPage.navigate(searchUrl);
        await runSearchFlow(searchPage, {
          trace,
          query: { target: { label: 'Search' }, value: 'alpha' },
          submit: { text: 'Search', role: 'button' },
          success: { kind: 'text', text: 'Result for' }
        });
        await searchPage.close();

        const searchPanelPage = await browser.openPage(searchPanelUrl);
        await searchPanelPage.navigate(searchPanelUrl);
        await runSearchFlow(searchPanelPage, {
          trace,
          openSearch: { text: 'Open Search', role: 'button' },
          query: { target: { label: 'Search docs' }, value: 'beta' },
          submitMode: 'pressEnter',
          success: { kind: 'text', text: 'Result for beta' }
        });
        await searchPanelPage.close();

        const formPage = await browser.openPage(formUrl);
        await formPage.navigate(formUrl);
        await runFormSubmission(formPage, {
          trace,
          fields: [
            { kind: 'fill', target: { label: 'Full name' }, value: 'Jane Doe' },
            { kind: 'select', target: { label: 'Category' }, value: 'alpha' }
          ],
          submit: { text: 'Submit', role: 'button' },
          success: { kind: 'success', text: 'Submitted' }
        });
        await formPage.close();

        const componentFormPage = await browser.openPage(componentFormUrl);
        await componentFormPage.navigate(componentFormUrl);
        await runFormSubmission(componentFormPage, {
          trace,
          fields: [
            { kind: 'fill', target: { label: 'Full name' }, value: 'Jane Doe' },
            {
              kind: 'select',
              target: { label: 'Category', role: 'combobox' },
              value: 'beta',
              optionPanelSelectors: ['#category-panel']
            }
          ],
          submit: { text: 'Submit', role: 'button' },
          success: { kind: 'text', text: 'Submitted Jane Doe / beta' }
        });
        await componentFormPage.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );

  it(
    'supports combobox-style search profile keys with option fallback',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const comboboxUrl = toFileUrl(path.join(baseDir, 'search-combobox.html'));
      const trace = new TraceRecorder({ enabled: false });

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(comboboxUrl);
        await page.navigate(comboboxUrl);

        const result = await runSearchFlow(page, {
          trace,
          query: { value: 'typescript' },
          inputTargets: [{ label: 'Topic search' }],
          inputComboboxTargets: [{ role: 'combobox', text: 'Search topic' }],
          inputOptionPanelSelectors: ['#combo-options'],
          submitMode: 'pressEnter',
          success: { kind: 'text', text: 'Result for typescript' }
        });

        expect(result.submitMode).toBe('pressEnter');
        expect(result.diagnostics?.environment.hasComplexDom).toBe(false);

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );

  it(
    'falls back to Enter when click fails',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const searchPanelUrl = toFileUrl(path.join(baseDir, 'search-panel.html'));
      const trace = new TraceRecorder({ enabled: false });

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(searchPanelUrl);
        await page.navigate(searchPanelUrl);

        await page.evaluate('window.__hideSubmit = true;');

        const result = await runSearchFlow(page, {
          trace,
          openSearch: { text: 'Open Search', role: 'button' },
          query: { target: { label: 'Search docs' }, value: 'gamma' },
          submitMode: 'auto',
          submit: { text: 'Go', role: 'button' },
          success: { kind: 'text', text: 'Result for gamma' }
        });
        expect(result.diagnostics?.recovery.attempts ?? 0).toBeGreaterThan(0);

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );

  it(
    'opens search panel with global keys when enabled',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const searchPanelUrl = toFileUrl(path.join(baseDir, 'search-panel.html'));
      const trace = new TraceRecorder({ enabled: false });

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(searchPanelUrl);
        await page.navigate(searchPanelUrl);

        const result = await runSearchFlow(page, {
          trace,
          openSearchKeysGlobal: ['/'],
          openSearchKeysGlobalEnabled: true,
          inputTargets: [{ label: 'Search docs' }],
          query: { value: 'delta' },
          submitMode: 'pressEnter',
          success: { kind: 'text', text: 'Result for delta' }
        });
        expect(result.diagnostics?.environment.hasComplexDom).toBe(false);
        expect(typeof result.diagnostics?.bot.signalCount).toBe('number');

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );

  it(
    'ignores global keys when not enabled',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const searchPanelUrl = toFileUrl(path.join(baseDir, 'search-panel.html'));
      const trace = new TraceRecorder({ enabled: false });

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(searchPanelUrl);
        await page.navigate(searchPanelUrl);

        try {
          await runSearchFlow(page, {
            trace,
            openSearchKeysGlobal: ['/'],
            inputTargets: [{ label: 'Search docs' }],
            query: { value: 'epsilon' },
            submitMode: 'pressEnter',
            success: { kind: 'text', text: 'Result for epsilon' }
          });
          throw new Error('Expected runSearchFlow to fail');
        } catch (error) {
          expect(error).toMatchObject({ code: ErrorCodes.ElementNotFound });
          const details = (error as { details?: { flowDiagnostics?: { environment?: { hasComplexDom?: boolean } } } }).details;
          expect(details?.flowDiagnostics?.environment?.hasComplexDom).toBe(false);
        }

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );
});
