import { afterEach, describe, expect, it } from 'vitest';
import { withRecovery } from '../../src/recovery/with-recovery';
import { clearRecoveryStrategies, registerRecoveryStrategy } from '../../src/recovery/strategy-registry';
import { AutomationError } from '../../src/shared/errors';
import { ErrorCodes } from '../../src/shared/error-codes';

const fakePage = {} as never;

describe('withRecovery strategies', () => {
  afterEach(() => {
    clearRecoveryStrategies();
  });

  it('uses option strategy matched by error code', async () => {
    let calls = 0;
    let strategyRuns = 0;

    const result = await withRecovery(
      'safeClick',
      async () => {
        calls += 1;
        if (calls === 1) {
          throw new AutomationError(ErrorCodes.ElementNotFound, 'not found');
        }
        return 'ok';
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          strategies: [
            {
              id: 'code-element-not-found',
              match: { codes: [ErrorCodes.ElementNotFound] },
              run: async (context) => {
                strategyRuns += 1;
                expect(context.layer).toBe('locator');
              }
            }
          ]
        }
      }
    );

    expect(result).toBe('ok');
    expect(calls).toBe(2);
    expect(strategyRuns).toBe(1);
  });

  it('uses globally registered strategy matched by failure layer', async () => {
    let strategyRuns = 0;
    registerRecoveryStrategy({
      id: 'wait-layer-strategy',
      match: { layers: ['wait'] },
      run: async (context) => {
        strategyRuns += 1;
        expect(context.error.code).toBe(ErrorCodes.Timeout);
      }
    });

    let calls = 0;
    const result = await withRecovery(
      'safePress',
      async () => {
        calls += 1;
        if (calls === 1) {
          throw new AutomationError(ErrorCodes.Timeout, 'wait timeout');
        }
        return 1;
      },
      {
        page: fakePage,
        recovery: { maxRetries: 2 }
      }
    );

    expect(result).toBe(1);
    expect(calls).toBe(2);
    expect(strategyRuns).toBe(1);
  });

  it('respects strategy maxRetries override', async () => {
    let calls = 0;
    await expect(withRecovery(
      'safeFill',
      async () => {
        calls += 1;
        throw new AutomationError(ErrorCodes.Timeout, 'still timeout');
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 5,
          strategies: [
            {
              id: 'no-retry-timeout',
              match: { codes: [ErrorCodes.Timeout] },
              maxRetries: 0
            }
          ]
        }
      }
    )).rejects.toThrow('still timeout');

    expect(calls).toBe(1);
  });

  it('injects recovery summary into object result when recovered', async () => {
    let calls = 0;
    const result = await withRecovery<{ ok: boolean; recovery?: { action?: string; attempts?: number; recovered?: boolean; lastErrorCode?: string } }>(
      'safeSelect',
      async () => {
        calls += 1;
        if (calls === 1) {
          throw new AutomationError(ErrorCodes.ElementNotFound, 'first failed');
        }
        return { ok: true };
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          baseDelayMs: 1,
          jitterMs: 0
        }
      }
    );

    expect(result.ok).toBe(true);
    expect(result.recovery?.action).toBe('safeSelect');
    expect(result.recovery?.attempts).toBe(1);
    expect(result.recovery?.recovered).toBe(true);
    expect(result.recovery?.lastErrorCode).toBe(ErrorCodes.ElementNotFound);
  });

  it('injects recovery summary into automation error details on final failure', async () => {
    let calls = 0;
    await expect(withRecovery(
      'safeFill',
      async () => {
        calls += 1;
        throw new AutomationError(ErrorCodes.Timeout, 'still timeout', { reason: 'network busy' });
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 1,
          baseDelayMs: 1,
          jitterMs: 0
        }
      }
    )).rejects.toMatchObject({
      details: {
        reason: 'network busy',
        recovery: {
          action: 'safeFill',
          attempts: 1,
          recovered: false,
          lastErrorCode: ErrorCodes.Timeout
        }
      }
    });

    expect(calls).toBe(2);
  });

  it('fails fast when deny-list matches error policy', async () => {
    let calls = 0;
    await expect(withRecovery(
      'safeClick',
      async () => {
        calls += 1;
        throw new AutomationError(ErrorCodes.Timeout, 'deny-list matched');
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          denyList: [{ codes: [ErrorCodes.Timeout] }]
        }
      }
    )).rejects.toThrow('deny-list matched');
    expect(calls).toBe(1);
  });

  it('recovers only when allow-list policy matches', async () => {
    let calls = 0;
    await expect(withRecovery(
      'safeClick',
      async () => {
        calls += 1;
        throw new AutomationError(ErrorCodes.ElementNotFound, 'not allowed to retry');
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          allowList: [{ codes: [ErrorCodes.Timeout] }]
        }
      }
    )).rejects.toThrow('not allowed to retry');
    expect(calls).toBe(1);
  });

  it('fails fast when deny-list matches action route', async () => {
    let calls = 0;
    await expect(withRecovery(
      'safeFill',
      async () => {
        calls += 1;
        throw new AutomationError(ErrorCodes.Timeout, 'deny by action');
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          denyList: [{ actions: ['safeFill'] }]
        }
      }
    )).rejects.toThrow('deny by action');
    expect(calls).toBe(1);
  });

  it('recovers when allow-list matches failure layer route', async () => {
    let calls = 0;
    const result = await withRecovery(
      'safePress',
      async () => {
        calls += 1;
        if (calls === 1) {
          throw new AutomationError(ErrorCodes.Timeout, 'allow by layer');
        }
        return 'ok';
      },
      {
        page: fakePage,
        recovery: {
          maxRetries: 2,
          baseDelayMs: 1,
          jitterMs: 0,
          allowList: [{ layers: ['wait'] }]
        }
      }
    );

    expect(result).toBe('ok');
    expect(calls).toBe(2);
  });
});
