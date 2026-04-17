export interface ReadyState {
  ready: boolean;
  reasons: string[];
  details?: Record<string, unknown>;
}

export interface ReadinessOptions {
  stabilityDelayMs?: number;
  includeLoadingCheck?: boolean;
  includeNetworkCheck?: boolean;
  pendingRequests?: number;
  allowObscured?: boolean;
  allowHidden?: boolean;
}
