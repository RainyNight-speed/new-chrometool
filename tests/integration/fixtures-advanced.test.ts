import path from 'node:path';
import { describe, it } from 'vitest';
import { connectBrowser } from '../../src/cdp/browser-connector';
import { safeClick } from '../../src/action/safe-click';
import { safeFill } from '../../src/action/safe-fill';
import { waitForState } from '../../src/state/wait-for-state';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

describe('advanced fixture integration', () => {
  it(
    'handles modal validation flow',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const modalUrl = toFileUrl(path.join(baseDir, 'modal-validation.html'));
      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(modalUrl);
        await page.navigate(modalUrl);

        await safeClick(page, { text: 'Submit', role: 'button' }, {
          waitFor: { kind: 'formError', text: 'required' }
        });

        await safeFill(page, { label: 'Email' }, 'demo@example.com');
        await safeClick(page, { text: 'Submit', role: 'button' }, {
          waitFor: { kind: 'modal', state: 'open' }
        });

        await safeClick(page, { text: 'Confirm', role: 'button' }, {
          waitFor: { kind: 'success', text: 'Subscription confirmed' }
        });

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );

  it(
    'handles loading async search',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const loadingUrl = toFileUrl(path.join(baseDir, 'loading-search.html'));
      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(loadingUrl);
        await page.navigate(loadingUrl);

        await safeFill(page, { label: 'Search' }, 'alpha');
        await safeClick(page, { text: 'Search', role: 'button' });

        await waitForState(page, { kind: 'success', text: 'Result for' }, { timeoutMs: 5000, intervalMs: 100 });

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );
});
