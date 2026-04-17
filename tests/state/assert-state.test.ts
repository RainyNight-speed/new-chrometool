import { describe, expect, it } from 'vitest';
import type { PageSession } from '../../src/cdp/page-session';
import { assertState } from '../../src/state/assert-state';
import { AutomationError } from '../../src/shared/errors';
import { ErrorCodes } from '../../src/shared/error-codes';

const createPage = (bodyText: string): PageSession => {
  return {
    evaluate: async () => bodyText
  } as PageSession;
};

describe('assertState', () => {
  it('throws timeout error when condition is not met', async () => {
    const page = createPage('no match');

    await expect(
      assertState(page, { kind: 'text', text: 'expected' }, { timeoutMs: 20, intervalMs: 5 })
    ).rejects.toMatchObject<AutomationError>({
      code: ErrorCodes.Timeout,
      name: 'AutomationError'
    });
  });
});
