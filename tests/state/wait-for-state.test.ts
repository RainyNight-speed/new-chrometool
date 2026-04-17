import { describe, expect, it, vi } from 'vitest';
import type { PageSession } from '../../src/cdp/page-session';
import { waitForState } from '../../src/state/wait-for-state';
import { capturePageSnapshot } from '../../src/snapshot/capture-page-snapshot';

vi.mock('../../src/snapshot/capture-page-snapshot', () => ({
  capturePageSnapshot: vi.fn()
}));

const createPage = (overrides?: Partial<PageSession>): PageSession => {
  const evaluate = async (expression: string): Promise<unknown> => {
    if (expression.includes('document.body')) {
      return 'Hello world';
    }
    if (expression.includes('role="dialog"')) {
      return { exists: true };
    }
    if (expression.includes('aria-invalid')) {
      return { exists: true };
    }
    if (expression.includes('data-success')) {
      return { exists: true };
    }
    if (expression.includes('readVideo')) {
      return {
        ok: true,
        paused: false,
        ended: false,
        duration: 120,
        currentTime: 10,
        readyState: 3,
        source: 'document'
      };
    }
    return { exists: false };
  };

  return {
    evaluate,
    getUrl: async () => 'https://example.com/dashboard',
    getTitle: async () => 'Dashboard',
    ...overrides
  } as PageSession;
};

describe('waitForState', () => {
  it('resolves on text presence', async () => {
    const page = createPage();
    const result = await waitForState(page, { kind: 'text', text: 'hello' }, { timeoutMs: 50, intervalMs: 5 });

    expect(result.ok).toBe(true);
  });

  it('resolves on url match', async () => {
    const page = createPage();
    const result = await waitForState(page, { kind: 'url', url: 'dashboard' }, { timeoutMs: 50, intervalMs: 5 });

    expect(result.ok).toBe(true);
  });

  it('resolves on title match', async () => {
    const page = createPage();
    const result = await waitForState(page, { kind: 'title', title: 'Dash' }, { timeoutMs: 50, intervalMs: 5 });

    expect(result.ok).toBe(true);
  });

  it('resolves when element is visible', async () => {
    const page = createPage();
    const snapshot = {
      capturedAt: new Date().toISOString(),
      url: 'https://example.com',
      title: 'Example',
      viewport: { width: 1, height: 1, devicePixelRatio: 1 },
      activeElement: undefined,
      accessibility: { nodes: [] },
      interactiveElements: [
        {
          tagName: 'BUTTON',
          selector: '#ok',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      frames: [],
      shadowRoots: [],
      scrollables: [],
      overlays: [],
      loadingIndicators: []
    };
    vi.mocked(capturePageSnapshot).mockResolvedValue(snapshot);

    const result = await waitForState(page, { kind: 'element', target: { selector: '#ok' } }, {
      timeoutMs: 50,
      intervalMs: 5
    });

    expect(result.ok).toBe(true);
  });

  it('resolves on network idle', async () => {
    const page = createPage();
    const networkObserver = {
      getPending: () => []
    } as unknown as import('../../src/cdp/network-observer').NetworkObserver;
    const result = await waitForState(
      page,
      { kind: 'networkIdle', pendingMax: 0, stableMs: 0 },
      { timeoutMs: 50, intervalMs: 5, networkObserver }
    );

    expect(result.ok).toBe(true);
  });

  it('resolves on modal, form error, and success markers', async () => {
    const page = createPage();

    const modal = await waitForState(page, { kind: 'modal', state: 'open' }, { timeoutMs: 50, intervalMs: 5 });
    const error = await waitForState(page, { kind: 'formError' }, { timeoutMs: 50, intervalMs: 5 });
    const success = await waitForState(page, { kind: 'success' }, { timeoutMs: 50, intervalMs: 5 });

    expect(modal.ok).toBe(true);
    expect(error.ok).toBe(true);
    expect(success.ok).toBe(true);
  });

  it('supports all/any composite conditions', async () => {
    const page = createPage();
    const allResult = await waitForState(
      page,
      {
        kind: 'all',
        conditions: [
          { kind: 'text', text: 'hello' },
          { kind: 'url', url: 'dashboard' }
        ]
      },
      { timeoutMs: 50, intervalMs: 5 }
    );

    const anyResult = await waitForState(
      page,
      {
        kind: 'any',
        conditions: [
          { kind: 'title', title: 'Missing' },
          { kind: 'title', title: 'Dashboard' }
        ]
      },
      { timeoutMs: 50, intervalMs: 5 }
    );

    const allFail = await waitForState(
      page,
      {
        kind: 'all',
        conditions: [
          { kind: 'text', text: 'hello' },
          { kind: 'title', title: 'Missing' }
        ]
      },
      { timeoutMs: 20, intervalMs: 5 }
    );

    expect(allResult.ok).toBe(true);
    expect(anyResult.ok).toBe(true);
    expect(allFail.ok).toBe(false);
  });

  it('resolves on media readiness', async () => {
    const page = createPage();
    const result = await waitForState(page, {
      kind: 'media',
      state: 'playing',
      minProgressSeconds: 5
    }, {
      timeoutMs: 50,
      intervalMs: 5
    });

    expect(result.ok).toBe(true);
  });
});
