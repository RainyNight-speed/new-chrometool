import type { TraceOptions, TraceStep, TraceLevel } from '../trace/types';

export interface CliRuntimeArgs {
  inputPath?: string;
  pretty: boolean;
  help: boolean;
  traceLevel?: TraceLevel;
  failOnUnknownError: boolean;
}

const TRACE_LEVELS: TraceLevel[] = ['minimal', 'debug'];

const parseTraceLevel = (value: string): TraceLevel => {
  const normalized = value.trim();
  const matched = TRACE_LEVELS.find((item) => item === normalized);
  if (!matched) {
    throw new Error(`Invalid --trace-level value: ${value}. Expected one of: minimal, debug`);
  }
  return matched;
};

export const parseCliRuntimeArgs = (argv: string[]): CliRuntimeArgs => {
  const args: CliRuntimeArgs = {
    pretty: false,
    help: false,
    failOnUnknownError: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === '--input') {
      const inputPath = argv[i + 1];
      if (!inputPath) {
        throw new Error('--input requires a value');
      }
      args.inputPath = inputPath;
      i += 1;
    } else if (value === '--pretty') {
      args.pretty = true;
    } else if (value === '--help' || value === '-h') {
      args.help = true;
    } else if (value === '--trace-level') {
      const level = argv[i + 1];
      if (!level) {
        throw new Error('--trace-level requires a value');
      }
      args.traceLevel = parseTraceLevel(level);
      i += 1;
    } else if (value === '--fail-on-unknown-error') {
      args.failOnUnknownError = true;
    }
  }
  return args;
};

export const mergeTraceOptionsWithCliArgs = (
  trace: TraceOptions | undefined,
  args: CliRuntimeArgs
): TraceOptions => {
  const merged: TraceOptions = { ...(trace ?? {}) };
  if (args.traceLevel) {
    merged.traceLevel = args.traceLevel;
    merged.debug = args.traceLevel === 'debug';
  }
  return merged;
};

const getFailedStepErrorName = (step: TraceStep): string | undefined => {
  const details = step.details;
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return undefined;
  }
  const error = details.error;
  if (typeof error === 'string' && error.length > 0) {
    return 'UnknownError';
  }
  if (!error || typeof error !== 'object' || Array.isArray(error)) {
    return undefined;
  }
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' && name.length > 0 ? name : 'UnknownError';
};

export const isUnknownFailedTraceStep = (step: TraceStep): boolean => {
  if (step.status !== 'failed') {
    return false;
  }
  if (step.layer === 'unknown') {
    return true;
  }
  const errorName = getFailedStepErrorName(step);
  if (!errorName) {
    return false;
  }
  return errorName !== 'AutomationError';
};

export const assertUnknownErrorGate = (steps: TraceStep[], enabled: boolean): void => {
  if (!enabled) {
    return;
  }
  const unknownCount = steps.filter((step) => isUnknownFailedTraceStep(step)).length;
  if (unknownCount > 0) {
    throw new Error(`Unknown trace errors detected: ${unknownCount}`);
  }
};
