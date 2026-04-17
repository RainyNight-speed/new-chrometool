import type { TargetDescriptor } from '../locator/types';
import type { StateCondition } from '../state/types';
import type { TraceRecorder } from '../trace/trace-recorder';
import type { NetworkObserver } from '../cdp/network-observer';
import type { ReadinessOptions } from '../readiness/types';
import type { RecoveryOptions } from '../recovery/types';

export interface FlowRecoveryDiagnostics {
  attempts: number;
  recoveredActions: number;
  totalWaitMs: number;
  strategiesUsed: string[];
  actions: string[];
}

export type SearchBotSignalSource = 'url' | 'title' | 'overlay' | 'loading';

export interface SearchBotSignal {
  source: SearchBotSignalSource;
  keyword: string;
  text: string;
}

export interface SearchBotDiagnostics {
  suspected: boolean;
  signalCount: number;
  signals: SearchBotSignal[];
}

export interface SearchEnvironmentDiagnostics {
  frameCount: number;
  shadowRootCount: number;
  overlayCount: number;
  loadingIndicatorCount: number;
  hasIframe: boolean;
  hasShadowDom: boolean;
  hasComplexDom: boolean;
}

export interface SearchFlowDiagnostics {
  recovery?: FlowRecoveryDiagnostics;
  environment: SearchEnvironmentDiagnostics;
  bot: SearchBotDiagnostics;
}

export interface FlowBaseOptions {
  trace?: TraceRecorder | undefined;
  readiness?: ReadinessOptions | undefined;
  recovery?: RecoveryOptions | undefined;
  networkObserver?: NetworkObserver | undefined;
}

export interface LoginFlowInput extends FlowBaseOptions {
  username: { target: TargetDescriptor; value: string };
  password?: { target: TargetDescriptor; value: string };
  submit: TargetDescriptor;
  success?: StateCondition;
}

export interface SearchProfile {
  openSearch?: TargetDescriptor | TargetDescriptor[];
  openSearchKeys?: string[];
  openSearchKeysGlobal?: string[];
  openSearchKeysGlobalEnabled?: boolean;
  openSearchTimeoutMs?: number;
  searchUrlTemplate?: string;
  directNavigatePreferred?: boolean;
  directNavigateOnly?: boolean;
  directNavigateOnMissingInput?: boolean;
  inputTargets?: TargetDescriptor[];
  inputComboboxTargets?: TargetDescriptor[];
  inputOptionTargets?: TargetDescriptor[];
  inputOptionPanelSelectors?: string[];
  submitTargets?: TargetDescriptor[];
  submitMode?: 'click' | 'pressEnter' | 'auto';
  success?: StateCondition;
  successTimeoutMs?: number;
  successIntervalMs?: number;
}

export interface SearchFlowInput extends FlowBaseOptions, SearchProfile {
  query: { target?: TargetDescriptor; value: string };
  submit?: TargetDescriptor;
}

export interface SearchFlowResult {
  inputTarget?: TargetDescriptor;
  submitTarget?: TargetDescriptor;
  submitMode: 'click' | 'pressEnter' | 'auto';
  diagnostics?: SearchFlowDiagnostics;
  snapshot?: {
    url: string;
    title: string;
    inputCandidateCount: number;
    submitCandidateCount: number;
  };
}

export type FormFieldInput =
  | { kind: 'fill'; target: TargetDescriptor; value: string; clear?: boolean }
  | { kind: 'select'; target: TargetDescriptor; value: string; optionPanelSelectors?: string[] }
  | { kind: 'upload'; target: TargetDescriptor; files: string[] };

export interface FormSubmissionInput extends FlowBaseOptions {
  fields: FormFieldInput[];
  submit: TargetDescriptor;
  success?: StateCondition;
}
