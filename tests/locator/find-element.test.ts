import { describe, expect, it } from 'vitest';
import { findElementInSnapshot } from '../../src/locator/find-element';

describe('findElementInSnapshot', () => {
  it('prioritizes selector match over other signals', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'BUTTON',
          selector: '#submit',
          text: 'Save',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        },
        {
          tagName: 'BUTTON',
          selector: '#other',
          text: 'Submit',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      { selector: '#submit', text: 'Submit' }
    );

    expect(matches[0]?.element.selector).toBe('#submit');
    expect(matches[0]?.reasons).toContain('selector');
  });

  it('matches text with whitespace normalization and case-insensitivity', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'BUTTON',
          selector: '#login',
          text: 'Sign   In',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      { text: 'sign in' }
    );

    expect(matches[0]?.reasons).toContain('text');
    expect(matches[0]?.score).toBeGreaterThanOrEqual(15);
  });

  it('accepts small edit distance for noisy text', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'BUTTON',
          selector: '#login',
          text: 'Logn',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      { text: 'Login' }
    );

    expect(matches[0]?.reasons).toContain('text');
    expect(matches[0]?.score).toBeGreaterThan(0);
  });

  it('uses context, label, and placeholder signals', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'INPUT',
          selector: '#email',
          label: 'Email Address',
          placeholder: 'name@example.com',
          context: { sectionText: 'Billing Settings' },
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      {
        label: 'Email',
        placeholder: 'example',
        contextText: 'Billing'
      }
    );

    expect(matches[0]?.reasons).toEqual(expect.arrayContaining(['label', 'placeholder', 'context']));
  });

  it('prefers visible elements when scores tie', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'BUTTON',
          selector: '#hidden',
          text: 'Continue',
          visible: false,
          disabled: false,
          obscured: false,
          stable: true
        },
        {
          tagName: 'BUTTON',
          selector: '#visible',
          text: 'Continue',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      { text: 'Continue' }
    );

    expect(matches[0]?.element.selector).toBe('#visible');
  });
});
