import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { connectBrowser } from '../../src/cdp/browser-connector';
import { safeFill } from '../../src/action/safe-fill';
import { safeSelect } from '../../src/action/safe-select';
import { safeUpload } from '../../src/action/safe-upload';
import { capturePageSnapshot } from '../../src/snapshot/capture-page-snapshot';
import { findElementInSnapshot } from '../../src/locator/find-element';
import { evaluateReadiness } from '../../src/readiness/evaluate-readiness';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

describe('shadow DOM actions', () => {
  it(
    'fills, selects, uploads with deep selectors',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const shadowUrl = toFileUrl(path.join(baseDir, 'shadow.html'));
      const uploadPath = path.join(baseDir, 'upload.txt');

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(shadowUrl);
        await page.navigate(shadowUrl);

        await safeFill(page, { label: 'Shadow email' }, 'demo@shadow.local');
        await safeSelect(page, { label: 'Shadow choice' }, 'beta');
        await safeUpload(page, { label: 'Shadow file' }, [uploadPath]);

        const snapshot = await capturePageSnapshot(page);
        const selectMatch = findElementInSnapshot(snapshot.interactiveElements, { label: 'Shadow choice' })[0];
        expect(selectMatch).toBeDefined();
        expect(selectMatch?.element.selector).toContain('>>>');

        const readiness = await evaluateReadiness(page, selectMatch!.element.selector);
        expect(readiness.ready).toBe(true);

        const values = await page.evaluate<{
          email: string;
          choice: string;
          uploaded: string;
        }>(`(() => {
          const querySelectorDeep = (value) => {
            const parts = String(value).split('>>>').map((part) => part.trim()).filter(Boolean);
            let root = document;
            let el = null;
            for (const part of parts) {
              el = root.querySelector(part);
              if (!el) {
                return null;
              }
              if (part !== parts[parts.length - 1]) {
                root = el.shadowRoot;
                if (!root) {
                  return null;
                }
              }
            }
            return el;
          };
          const email = querySelectorDeep('#host >>> #shadow-email');
          const choice = querySelectorDeep('#host >>> #shadow-choice');
          const upload = querySelectorDeep('#host >>> #shadow-file');
          const uploaded = upload && upload.files && upload.files.length ? upload.files[0].name : '';
          return {
            email: email ? email.value : '',
            choice: choice ? choice.value : '',
            uploaded
          };
        })()`);

        expect(values.email).toBe('demo@shadow.local');
        expect(values.choice).toBe('beta');
        expect(values.uploaded).toBe('upload.txt');

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );
});
