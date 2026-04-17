import path from 'node:path';
import { connectBrowser } from '../cdp/browser-connector';
import { capturePageSnapshot } from '../snapshot/capture-page-snapshot';
import { TraceRecorder } from '../trace/trace-recorder';

const run = async () => {
  const url = process.env.DEMO_URL ?? 'https://example.com';
  const outputDir = path.resolve(process.cwd(), 'output');
  const trace = new TraceRecorder({ outputDir });

  const browser = await connectBrowser({ launch: true, headless: true });
  const page = await browser.openPage(url);
  trace.setPageId(page.targetId);
  const networkObserver = page.createNetworkObserver();
  const consoleObserver = page.createConsoleObserver();
  await networkObserver.start();
  await consoleObserver.start();
  await page.navigate(url);

  const snapshot = await capturePageSnapshot(page);
  const screenshotPath = path.join(outputDir, `demo-${Date.now()}.png`);
  await page.takeScreenshot(screenshotPath);

  await new Promise((resolve) => setTimeout(resolve, 300));
  const networkSummary = networkObserver.getSummary();
  const consoleEntries = consoleObserver.getEntries();
  const step = trace.startStep('snapshot', url, { elementCount: snapshot.interactiveElements.length });
  trace.endStep(step, 'success', {
    screenshotPath,
    networkSummary,
    consoleEntries
  });
  await trace.flush();

  await page.close();
  await browser.close();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
