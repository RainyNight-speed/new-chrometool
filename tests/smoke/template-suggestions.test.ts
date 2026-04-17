import { describe, expect, it } from 'vitest';
import { buildSmokeTemplateSuggestions } from '../../src/smoke/template-suggestions';

describe('buildSmokeTemplateSuggestions', () => {
  it('picks the top successful path and keeps selector-only profile patch', () => {
    const report = buildSmokeTemplateSuggestions({
      runId: 'run-1',
      generatedAt: '2026-04-16T10:00:00.000Z',
      results: [
        {
          id: 'site-a',
          name: 'Site A',
          url: 'https://a.example.com',
          difficulty: 'hard',
          paths: [
            {
              path: 'click',
              success: true,
              durationMs: 1200,
              flaky: false,
              diagnostics: {
                environment: { hasComplexDom: true },
                bot: { suspected: false }
              },
              usedInputTarget: { selector: '#q', placeholder: 'ignore-me' },
              usedSubmitTarget: { selector: '.submit-btn', text: 'Search' }
            },
            {
              path: 'press',
              success: true,
              durationMs: 900,
              diagnostics: {
                environment: { hasComplexDom: true },
                bot: { suspected: false }
              },
              usedInputTarget: { placeholder: 'Search' }
            }
          ]
        }
      ]
    });

    expect(report.sourceRunId).toBe('run-1');
    expect(report.suggestions).toHaveLength(1);
    const suggestion = report.suggestions[0];
    expect(suggestion?.templateId).toBe('cn-complex-dom');
    expect(suggestion?.selectedPath).toBe('click');
    expect(suggestion?.profilePatch).toEqual({
      submitMode: 'click',
      inputTargets: [{ selector: '#q' }],
      submitTargets: [{ selector: '.submit-btn' }]
    });
    expect(suggestion?.reasons).toContain('stable-input-selector');
    expect(suggestion?.reasons).toContain('stable-submit-selector');
  });

  it('falls back to anti-bot-safe when press path is selected and bot is suspected', () => {
    const report = buildSmokeTemplateSuggestions({
      runId: 'run-2',
      generatedAt: '2026-04-16T11:00:00.000Z',
      results: [
        {
          id: 'site-b',
          name: 'Site B',
          url: 'https://b.example.com',
          paths: [
            {
              path: 'click',
              success: true,
              durationMs: 1400,
              flaky: true,
              diagnostics: {
                environment: { hasComplexDom: false },
                bot: { suspected: true }
              },
              usedInputTarget: { placeholder: 'Search' }
            },
            {
              path: 'press',
              success: true,
              durationMs: 1800,
              diagnostics: {
                environment: { hasComplexDom: false },
                bot: { suspected: true }
              },
              usedInputTarget: { selector: '#keyword' }
            }
          ]
        }
      ]
    });

    expect(report.suggestions).toHaveLength(1);
    const suggestion = report.suggestions[0];
    expect(suggestion?.templateId).toBe('cn-antibot-safe');
    expect(suggestion?.selectedPath).toBe('press');
    expect(suggestion?.profilePatch).toEqual({
      submitMode: 'pressEnter',
      inputTargets: [{ selector: '#keyword' }]
    });
    expect(suggestion?.reasons).toContain('anti-bot-safe');
    expect(suggestion?.reasons).toContain('bot-suspected');
  });

  it('records skipped sites when no successful path exists', () => {
    const report = buildSmokeTemplateSuggestions({
      runId: 'run-3',
      generatedAt: '2026-04-16T12:00:00.000Z',
      results: [
        {
          id: 'site-c',
          name: 'Site C',
          url: 'https://c.example.com',
          paths: [
            {
              path: 'click',
              success: false,
              durationMs: 500
            }
          ]
        }
      ]
    });

    expect(report.suggestions).toHaveLength(0);
    expect(report.skippedSites).toEqual([
      {
        siteId: 'site-c',
        siteName: 'Site C',
        reason: 'NO_SUCCESS_PATH'
      }
    ]);
  });
});
