import type { TraceLayer } from './types';

export const inferTraceLayerByStepName = (name: string): TraceLayer => {
  if (name === 'recovery' || name.startsWith('recovery:')) {
    return 'recovery';
  }
  if (name.startsWith('wait') || name.startsWith('assert') || name.includes('waitFor')) {
    return 'wait';
  }
  if (name.includes('readiness') || name.startsWith('ready:')) {
    return 'readiness';
  }
  if (name.includes('locator') || name.includes('findElement')) {
    return 'locator';
  }
  if (name.startsWith('safe') || name.startsWith('flow:') || name === 'snapshot') {
    return 'action';
  }
  return 'unknown';
};
