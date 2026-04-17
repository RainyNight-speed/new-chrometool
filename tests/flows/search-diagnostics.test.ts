import { describe, expect, it } from 'vitest';
import type { PageSnapshot } from '../../src/snapshot/types';
import {
  buildSearchBotDiagnostics,
  buildSearchEnvironmentDiagnostics,
  buildSearchFlowDiagnostics
} from '../../src/flows/search-diagnostics';

const buildSnapshot = (): PageSnapshot => ({
  capturedAt: new Date().toISOString(),
  url: 'https://example.com/check?captcha=true',
  title: '请完成安全验证',
  viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
  accessibility: { nodes: [] },
  activeElement: { tagName: 'INPUT', text: 'query' },
  interactiveElements: [],
  frames: [{ id: 'f1', url: 'https://example.com/frame', name: 'frame-1', depth: 1 }],
  shadowRoots: [{ hostSelector: '#host' }],
  scrollables: [],
  overlays: [{ selector: '.modal', text: '请完成验证码后继续' }],
  loadingIndicators: [{ selector: '.spinner', text: 'robot check in progress' }]
});

describe('search flow diagnostics', () => {
  it('builds environment diagnostics for iframe/shadow pages', () => {
    const snapshot = buildSnapshot();
    const diagnostics = buildSearchEnvironmentDiagnostics(snapshot);

    expect(diagnostics.frameCount).toBe(1);
    expect(diagnostics.shadowRootCount).toBe(1);
    expect(diagnostics.hasComplexDom).toBe(true);
  });

  it('detects anti-bot signals from url/title/overlay/loading', () => {
    const snapshot = buildSnapshot();
    const bot = buildSearchBotDiagnostics(snapshot);

    expect(bot.suspected).toBe(true);
    expect(bot.signalCount).toBeGreaterThan(0);
    expect(bot.signals.some((item) => item.source === 'overlay')).toBe(true);
    expect(bot.signals.some((item) => item.keyword === 'captcha')).toBe(true);
  });

  it('includes recovery summary when building flow diagnostics', () => {
    const snapshot = buildSnapshot();
    const diagnostics = buildSearchFlowDiagnostics(snapshot, {
      attempts: 2,
      recoveredActions: 1,
      totalWaitMs: 300,
      strategiesUsed: ['wait-layer-strategy'],
      actions: ['safeClick']
    });

    expect(diagnostics.recovery?.attempts).toBe(2);
    expect(diagnostics.environment.hasComplexDom).toBe(true);
    expect(diagnostics.bot.suspected).toBe(true);
  });
});
