import { describe, expect, it } from 'vitest';
import {
  clearRecoveryStrategies,
  listRecoveryStrategies,
  registerRecoveryStrategy,
  unregisterRecoveryStrategy
} from '../../src/recovery/strategy-registry';
import { ErrorCodes } from '../../src/shared/error-codes';

describe('recovery strategy registry', () => {
  it('supports register/list/unregister lifecycle', () => {
    clearRecoveryStrategies();
    registerRecoveryStrategy({
      id: 'wait-timeout',
      match: { codes: [ErrorCodes.Timeout], layers: ['wait'] },
      baseDelayMs: 10
    });

    const listed = listRecoveryStrategies();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe('wait-timeout');

    unregisterRecoveryStrategy('wait-timeout');
    expect(listRecoveryStrategies()).toHaveLength(0);
  });
});
