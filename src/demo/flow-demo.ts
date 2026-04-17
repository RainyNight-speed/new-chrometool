import path from 'node:path';
import { connectBrowser } from '../cdp/browser-connector';
import { TraceRecorder } from '../trace/trace-recorder';
import { runLoginFlow } from '../flows/login-flow';
import { runSearchFlow } from '../flows/search-flow';
import { runFormSubmission } from '../flows/form-submission-flow';

const toFileUrl = (filePath: string) => {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
};

const run = async () => {
  const baseDir = path.resolve(process.cwd(), 'tests/fixtures/pages');
  const loginUrl = process.env.DEMO_LOGIN_URL ?? toFileUrl(path.join(baseDir, 'login.html'));
  const searchUrl = process.env.DEMO_SEARCH_URL ?? toFileUrl(path.join(baseDir, 'search.html'));
  const formUrl = process.env.DEMO_FORM_URL ?? toFileUrl(path.join(baseDir, 'form.html'));
  const outputDir = path.resolve(process.cwd(), 'output');
  const trace = new TraceRecorder({ outputDir });

  const browser = await connectBrowser({ launch: true, headless: true });

  const loginPage = await browser.openPage(loginUrl);
  trace.setPageId(loginPage.targetId);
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
  trace.setPageId(searchPage.targetId);
  await searchPage.navigate(searchUrl);
  await runSearchFlow(searchPage, {
    trace,
    query: { target: { label: 'Search' }, value: 'alpha' },
    submit: { text: 'Search', role: 'button' },
    success: { kind: 'text', text: 'Result for' }
  });
  await searchPage.close();

  const formPage = await browser.openPage(formUrl);
  trace.setPageId(formPage.targetId);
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

  await trace.flush();
  await browser.close();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
