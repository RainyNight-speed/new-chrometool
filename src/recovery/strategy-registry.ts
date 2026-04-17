import type { RecoveryStrategy } from './types';

const strategyRegistry = new Map<string, RecoveryStrategy>();

export const registerRecoveryStrategy = (strategy: RecoveryStrategy): void => {
  strategyRegistry.set(strategy.id, strategy);
};

export const unregisterRecoveryStrategy = (strategyId: string): void => {
  strategyRegistry.delete(strategyId);
};

export const clearRecoveryStrategies = (): void => {
  strategyRegistry.clear();
};

export const listRecoveryStrategies = (): RecoveryStrategy[] => {
  return [...strategyRegistry.values()];
};
