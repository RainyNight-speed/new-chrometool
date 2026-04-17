import { describe, expect, it } from 'vitest';
import { evaluateReadiness } from '../../src/readiness/evaluate-readiness';
import type { PageSession } from '../../src/cdp/page-session';

const createPage = (result: unknown): PageSession => {
  return {
    evaluate: async () => result
  } as PageSession;
};

describe('evaluateReadiness', () => {
  it('returns ready when all checks pass', async () => {
    const page = createPage({
      exists: true,
      visible: true,
      disabled: false,
      obscured: false,
      stable: true,
      loadingDetected: false
    });

    const readiness = await evaluateReadiness(page, '#ok');

    expect(readiness.ready).toBe(true);
    expect(readiness.reasons).toHaveLength(0);
  });

  it('reports missing element', async () => {
    const page = createPage({
      exists: false,
      visible: false,
      disabled: false,
      obscured: false,
      stable: false,
      loadingDetected: false
    });

    const readiness = await evaluateReadiness(page, '#missing');

    expect(readiness.ready).toBe(false);
    expect(readiness.reasons).toContain('missing');
  });

  it('reports visibility, disabled, obscured, and unstable flags', async () => {
    const page = createPage({
      exists: true,
      visible: false,
      disabled: true,
      obscured: true,
      stable: false,
      loadingDetected: false
    });

    const readiness = await evaluateReadiness(page, '#field');

    expect(readiness.reasons).toEqual(
      expect.arrayContaining(['not_visible', 'disabled', 'obscured', 'unstable'])
    );
  });

  it('reports loading and network busy flags', async () => {
    const page = createPage({
      exists: true,
      visible: true,
      disabled: false,
      obscured: false,
      stable: true,
      loadingDetected: true
    });

    const readiness = await evaluateReadiness(page, '#busy', {
      includeNetworkCheck: true,
      pendingRequests: 2
    });

    expect(readiness.reasons).toEqual(expect.arrayContaining(['loading', 'network_busy']));
  });

  it('can ignore obscured and hidden reasons when requested', async () => {
    const page = createPage({
      exists: true,
      visible: false,
      disabled: false,
      obscured: true,
      stable: true,
      loadingDetected: false
    });

    const readiness = await evaluateReadiness(page, '#soft-check', {
      allowHidden: true,
      allowObscured: true
    });

    expect(readiness.ready).toBe(true);
    expect(readiness.reasons).toHaveLength(0);
  });
});
