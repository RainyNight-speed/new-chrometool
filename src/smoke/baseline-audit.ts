export type BaselineAuditSource = 'bootstrap' | 'cli' | 'env';

export interface BaselineSnapshot {
  runId?: string;
  generatedAt?: string;
  successRate?: number;
  adjustedSuccessRate?: number;
  blockedSuccessRate?: number;
}

export interface BaselineAuditEntry {
  updatedAt: string;
  source: BaselineAuditSource;
  actor: string;
  reason: string;
  baselinePath: string;
  from?: BaselineSnapshot;
  to: BaselineSnapshot;
}

export interface BuildBaselineAuditEntryInput {
  updatedAt?: string;
  source: BaselineAuditSource;
  actor?: string;
  reason?: string;
  baselinePath: string;
  from?: BaselineSnapshot;
  to: BaselineSnapshot;
}

const asString = (value: string | undefined): string | undefined => {
  if (!value) {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
};

const pickSnapshot = (value: BaselineSnapshot | undefined): BaselineSnapshot | undefined => {
  if (!value) {
    return undefined;
  }
  const snapshot: BaselineSnapshot = {};
  const runId = asString(value.runId);
  if (runId) {
    snapshot.runId = runId;
  }
  const generatedAt = asString(value.generatedAt);
  if (generatedAt) {
    snapshot.generatedAt = generatedAt;
  }
  if (typeof value.successRate === 'number' && Number.isFinite(value.successRate)) {
    snapshot.successRate = value.successRate;
  }
  if (typeof value.adjustedSuccessRate === 'number' && Number.isFinite(value.adjustedSuccessRate)) {
    snapshot.adjustedSuccessRate = value.adjustedSuccessRate;
  }
  if (typeof value.blockedSuccessRate === 'number' && Number.isFinite(value.blockedSuccessRate)) {
    snapshot.blockedSuccessRate = value.blockedSuccessRate;
  }
  return Object.keys(snapshot).length > 0 ? snapshot : undefined;
};

const defaultReasonBySource: Record<BaselineAuditSource, string> = {
  bootstrap: 'bootstrap-baseline',
  cli: 'manual-baseline-update',
  env: 'env-baseline-update'
};

export const buildBaselineAuditEntry = (input: BuildBaselineAuditEntryInput): BaselineAuditEntry => {
  const actor = asString(input.actor) ?? 'unknown';
  const reason = asString(input.reason) ?? defaultReasonBySource[input.source];
  const toSnapshot = pickSnapshot(input.to);
  if (!toSnapshot) {
    throw new Error('baseline audit requires a valid "to" snapshot');
  }
  const entry: BaselineAuditEntry = {
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    source: input.source,
    actor,
    reason,
    baselinePath: input.baselinePath,
    to: toSnapshot
  };
  const fromSnapshot = pickSnapshot(input.from);
  if (fromSnapshot) {
    entry.from = fromSnapshot;
  }
  return entry;
};
