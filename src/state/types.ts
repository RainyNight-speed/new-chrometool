import type { TargetDescriptor } from '../locator/types';

export type StateCondition =
  | { kind: 'text'; text: string; mode?: 'includes' | 'equals'; state?: 'present' | 'absent' }
  | { kind: 'url'; url: string; mode?: 'includes' | 'equals' }
  | { kind: 'title'; title: string; mode?: 'includes' | 'equals' }
  | { kind: 'element'; target: TargetDescriptor; state?: 'visible' | 'hidden' }
  | {
      kind: 'media';
      state?: 'ready' | 'playing' | 'paused' | 'ended';
      minProgressSeconds?: number;
      minProgressRatio?: number;
    }
  | { kind: 'networkIdle'; pendingMax?: number; stableMs?: number }
  | { kind: 'modal'; selector?: string; text?: string; state?: 'open' | 'closed' }
  | { kind: 'formError'; selector?: string; text?: string }
  | { kind: 'success'; selector?: string; text?: string }
  | { kind: 'all'; conditions: StateCondition[] }
  | { kind: 'any'; conditions: StateCondition[] };

export interface WaitForStateOptions {
  timeoutMs?: number;
  intervalMs?: number;
  networkObserver?: import('../cdp/network-observer').NetworkObserver | undefined;
}

export interface WaitForStateResult {
  ok: boolean;
  elapsedMs: number;
  lastObservation?: unknown;
}
