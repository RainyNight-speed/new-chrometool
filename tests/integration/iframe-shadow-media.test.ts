import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { connectBrowser } from '../../src/cdp/browser-connector';
import { safeFill } from '../../src/action/safe-fill';
import { waitForState } from '../../src/state/wait-for-state';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

describe('iframe + shadow + media fixture', () => {
  it(
    'fills shadow input inside iframe and observes media readiness',
    async () => {
      const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
      const comboUrl = toFileUrl(path.join(baseDir, 'iframe-shadow-media.html'));

      const browser = await connectBrowser({ launch: true, headless: true });

      try {
        const page = await browser.openPage(comboUrl);
        await page.navigate(comboUrl);

        const frameReady = await page.evaluate<boolean>(`(() => {
          return new Promise((resolve) => {
            const start = Date.now();
            const tick = () => {
            const frame = document.getElementById('combo-frame');
            const doc = frame && frame.contentDocument;
            const host = doc ? doc.getElementById('shadow-host') : null;
            const note = host && host.shadowRoot ? host.shadowRoot.getElementById('shadow-note') : null;
            const ready = doc && doc.readyState === 'complete' && note;
              if (ready) {
                resolve(true);
                return;
              }
              if (Date.now() - start > 2000) {
                resolve(false);
                return;
              }
              setTimeout(tick, 50);
            };
            tick();
          });
        })()`);
        expect(frameReady).toBe(true);

        await safeFill(page, { selector: '#combo-frame >>> #shadow-host >>> #shadow-note' }, 'hello');

        const inputValue = await page.evaluate<string>(`(() => {
          const frame = document.getElementById('combo-frame');
          const doc = frame && frame.contentDocument;
          const host = doc ? doc.getElementById('shadow-host') : null;
          const note = host && host.shadowRoot ? host.shadowRoot.getElementById('shadow-note') : null;
          return note && 'value' in note ? note.value : '';
        })()`);
        expect(inputValue).toBe('hello');

        const media = await waitForState(page, {
          kind: 'media',
          state: 'playing',
          minProgressSeconds: 2
        }, {
          timeoutMs: 3000,
          intervalMs: 100
        });

        expect(media.ok).toBe(true);

        await page.close();
      } finally {
        await browser.close();
      }
    },
    30000
  );
});
