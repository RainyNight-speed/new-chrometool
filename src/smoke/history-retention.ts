export interface SmokeHistoryRetentionOptions {
  keepDays?: number;
  keepCount?: number;
  nowMs?: number;
}

export interface SmokeHistoryRetentionSummary {
  originalCount: number;
  keptCount: number;
  removedCount: number;
  keepDays?: number;
  keepCount?: number;
  cutoffIso?: string;
}

export interface SmokeHistoryRetentionResult<T extends { generatedAt?: string; reportPath?: string }> {
  kept: T[];
  removed: T[];
  staleReportPaths: string[];
  summary: SmokeHistoryRetentionSummary;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const asPositiveInt = (value: number | undefined): number | undefined => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.floor(value);
};

const parseTimestamp = (value: string | undefined): number | null => {
  if (!value) {
    return null;
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
};

export const pruneSmokeHistory = <T extends { generatedAt?: string; reportPath?: string }>(
  history: T[],
  options: SmokeHistoryRetentionOptions = {}
): SmokeHistoryRetentionResult<T> => {
  const keepDays = asPositiveInt(options.keepDays);
  const keepCount = asPositiveInt(options.keepCount);
  if (!keepDays && !keepCount) {
    return {
      kept: [...history],
      removed: [],
      staleReportPaths: [],
      summary: {
        originalCount: history.length,
        keptCount: history.length,
        removedCount: 0
      }
    };
  }

  const nowMs = typeof options.nowMs === 'number' && Number.isFinite(options.nowMs)
    ? options.nowMs
    : Date.now();
  const cutoffMs = keepDays ? nowMs - (keepDays * DAY_MS) : undefined;
  const keepIndexes = new Set<number>();

  if (keepCount) {
    const start = Math.max(0, history.length - keepCount);
    for (let index = start; index < history.length; index += 1) {
      keepIndexes.add(index);
    }
  }

  if (cutoffMs !== undefined) {
    for (let index = 0; index < history.length; index += 1) {
      const entry = history[index];
      if (!entry) {
        continue;
      }
      const timestamp = parseTimestamp(entry.generatedAt);
      if (timestamp === null || timestamp >= cutoffMs) {
        keepIndexes.add(index);
      }
    }
  }

  const kept: T[] = [];
  const removed: T[] = [];
  for (let index = 0; index < history.length; index += 1) {
    const entry = history[index];
    if (!entry) {
      continue;
    }
    if (keepIndexes.has(index)) {
      kept.push(entry);
    } else {
      removed.push(entry);
    }
  }

  const staleReportPaths = removed
    .map((entry) => entry.reportPath)
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0);

  const summary: SmokeHistoryRetentionSummary = {
    originalCount: history.length,
    keptCount: kept.length,
    removedCount: removed.length
  };
  if (keepDays) {
    summary.keepDays = keepDays;
  }
  if (keepCount) {
    summary.keepCount = keepCount;
  }
  if (cutoffMs !== undefined) {
    summary.cutoffIso = new Date(cutoffMs).toISOString();
  }

  return {
    kept,
    removed,
    staleReportPaths,
    summary
  };
};
