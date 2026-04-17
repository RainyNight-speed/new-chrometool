import { describe, expect, it } from 'vitest';
import { findElementInSnapshot } from '../src/locator/find-element';

describe('locator scoring', () => {
  it('prioritizes selector match', () => {
    const matches = findElementInSnapshot(
      [
        {
          tagName: 'BUTTON',
          selector: '#submit',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        },
        {
          tagName: 'BUTTON',
          selector: '#other',
          visible: true,
          disabled: false,
          obscured: false,
          stable: true
        }
      ],
      { selector: '#submit' }
    );

    expect(matches[0]?.element.selector).toBe('#submit');
  });
});
