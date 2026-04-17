import type { PageSession } from '../cdp/page-session';
import { safeFill } from '../action/safe-fill';
import { safeClick } from '../action/safe-click';
import { safePress } from '../action/safe-press';
import { assertState } from '../state/assert-state';
import type { WaitForStateOptions } from '../state/types';
import { AutomationError, isAutomationError } from '../shared/errors';
import { ErrorCodes } from '../shared/error-codes';
import { sanitizeErrorDetails } from '../shared/error-redaction';
import { capturePageSnapshot } from '../snapshot/capture-page-snapshot';
import { findElementInSnapshot } from '../locator/find-element';
import type { TargetDescriptor } from '../locator/types';
import type { ActionResult } from '../action/action-utils';
import type {
  FlowRecoveryDiagnostics,
  SearchFlowDiagnostics,
  SearchFlowInput,
  SearchFlowResult
} from './types';
import type { RecoverySummary } from '../recovery/types';
import { buildSearchFlowDiagnostics } from './search-diagnostics';

const asArray = <T>(value?: T | T[]): T[] => {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
};

const replaceQueryPlaceholder = (value: string | undefined, query: string): string | undefined => {
  if (!value) {
    return undefined;
  }
  if (!value.includes('{query}')) {
    return value;
  }
  return value.replaceAll('{query}', query);
};

const resolveQueryTargets = (targets: TargetDescriptor[] | undefined, query: string): TargetDescriptor[] => {
  if (!targets || targets.length === 0) {
    return [];
  }
  return targets.map((target) => {
    const resolved: TargetDescriptor = { ...target };
    if (target.text !== undefined) {
      const text = replaceQueryPlaceholder(target.text, query);
      if (text !== undefined) {
        resolved.text = text;
      }
    }
    if (target.label !== undefined) {
      const label = replaceQueryPlaceholder(target.label, query);
      if (label !== undefined) {
        resolved.label = label;
      }
    }
    if (target.placeholder !== undefined) {
      const placeholder = replaceQueryPlaceholder(target.placeholder, query);
      if (placeholder !== undefined) {
        resolved.placeholder = placeholder;
      }
    }
    if (target.contextText !== undefined) {
      const contextText = replaceQueryPlaceholder(target.contextText, query);
      if (contextText !== undefined) {
        resolved.contextText = contextText;
      }
    }
    if (target.selector !== undefined) {
      const selector = replaceQueryPlaceholder(target.selector, query);
      if (selector !== undefined) {
        resolved.selector = selector;
      }
    }
    if (target.type !== undefined) {
      const type = replaceQueryPlaceholder(target.type, query);
      if (type !== undefined) {
        resolved.type = type;
      }
    }
    return resolved;
  });
};

const attachFlowDiagnosticsToError = (error: AutomationError, diagnostics: SearchFlowDiagnostics): void => {
  if (!error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
    (error as unknown as { details?: unknown }).details = sanitizeErrorDetails({ flowDiagnostics: diagnostics });
    return;
  }
  const details = error.details as Record<string, unknown>;
  (error as unknown as { details?: unknown }).details = {
    ...sanitizeErrorDetails(details),
    flowDiagnostics: diagnostics
  };
};

const pickTarget = (
  snapshot: Awaited<ReturnType<typeof capturePageSnapshot>>,
  targets: TargetDescriptor[]
): TargetDescriptor | undefined => {
  for (const target of targets) {
    const matches = findElementInSnapshot(snapshot.interactiveElements, target);
    if (matches.length > 0) {
      const visibleMatch = matches.find((match) => match.element.visible);
      return (visibleMatch ?? matches[0])?.element ? target : undefined;
    }
  }
  return undefined;
};

const waitForAnyTarget = async (
  page: PageSession,
  targets: TargetDescriptor[],
  timeoutMs: number
): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const snapshot = await capturePageSnapshot(page);
    const found = targets.some((target) =>
      findElementInSnapshot(snapshot.interactiveElements, target).some((match) => match.element.visible)
    );
    if (found) {
      return true;
    }

    await page.evaluate('new Promise((resolve) => setTimeout(resolve, 150))');
  }

  return false;
};

const clickFirstTarget = async (
  page: PageSession,
  targets: TargetDescriptor[],
  input: SearchFlowInput,
  onActionResult?: (result: ActionResult) => void
): Promise<TargetDescriptor | undefined> => {
  for (const target of targets) {
    try {
      const result = await safeClick(page, target, {
        trace: input.trace,
        readiness: input.readiness,
        recovery: input.recovery,
        networkObserver: input.networkObserver
      });
      onActionResult?.(result);
      return target;
    } catch (error) {
      const retryable = isAutomationError(error)
        && (error.code === ErrorCodes.ElementNotFound
          || error.code === ErrorCodes.ElementNotInteractable
          || error.code === ErrorCodes.ElementObscured);
      if (!retryable) {
        throw error;
      }
    }
  }

  return undefined;
};

const focusAndPressFirstTarget = async (
  page: PageSession,
  targets: TargetDescriptor[],
  keys: string[]
): Promise<boolean> => {
  const snapshot = await capturePageSnapshot(page);
  const pick = pickTarget(snapshot, targets);
  if (!pick) {
    return false;
  }
  const matches = findElementInSnapshot(snapshot.interactiveElements, pick);
  const selector = matches.find((match) => match.element.visible)?.element.selector ?? matches[0]?.element.selector;
  if (!selector) {
    return false;
  }

  await page.focus(selector);
  for (const key of keys) {
    await page.press(key);
  }

  return true;
};

const pressKeys = async (page: PageSession, keys: string[]): Promise<void> => {
  await page.focus('body');
  for (const key of keys) {
    await page.press(key);
  }
};

export const runSearchFlow = async (page: PageSession, input: SearchFlowInput): Promise<SearchFlowResult> => {
  const step = input.trace?.startStep('flow:search');
  let snapshotForDiagnostics: Awaited<ReturnType<typeof capturePageSnapshot>> | undefined;
  const recoverySummaries: RecoverySummary[] = [];
  const collectRecovery = (result: ActionResult) => {
    if (result.recovery) {
      recoverySummaries.push(result.recovery);
    }
  };
  const collectRecoveryFromError = (error: unknown) => {
    if (!isAutomationError(error) || !error.details || typeof error.details !== 'object' || Array.isArray(error.details)) {
      return;
    }
    const recovery = (error.details as Record<string, unknown>).recovery;
    if (!recovery || typeof recovery !== 'object' || Array.isArray(recovery)) {
      return;
    }
    const attempts = (recovery as { attempts?: unknown }).attempts;
    if (typeof attempts !== 'number' || attempts <= 0) {
      return;
    }
    recoverySummaries.push(recovery as RecoverySummary);
  };
  const summarizeRecovery = (): FlowRecoveryDiagnostics => {
    const attempts = recoverySummaries.reduce((sum, item) => sum + item.attempts, 0);
    const recoveredActions = recoverySummaries.filter((item) => item.recovered).length;
    const totalWaitMs = recoverySummaries.reduce((sum, item) => sum + item.totalWaitMs, 0);
    const strategies = new Set<string>();
    const actions = new Set<string>();
    for (const summary of recoverySummaries) {
      actions.add(summary.action);
      for (const strategy of summary.strategiesUsed) {
        strategies.add(strategy);
      }
    }
    return {
      attempts,
      recoveredActions,
      totalWaitMs,
      strategiesUsed: [...strategies],
      actions: [...actions]
    };
  };
  const buildFlowDiagnostics = (): SearchFlowDiagnostics | undefined => {
    if (!snapshotForDiagnostics) {
      return undefined;
    }
    const recovery = recoverySummaries.length > 0 ? summarizeRecovery() : undefined;
    return buildSearchFlowDiagnostics(snapshotForDiagnostics, recovery);
  };
  const inputTargets = input.inputTargets ?? (input.query.target ? [input.query.target] : []);
  const inputComboboxTargets = input.inputComboboxTargets ?? [];
  const inputOptionTargets = resolveQueryTargets(input.inputOptionTargets, input.query.value);
  const submitTargets = input.submitTargets ?? (input.submit ? [input.submit] : []);
  let navigatedByTemplate = false;
  try {
    if (input.directNavigatePreferred && input.searchUrlTemplate) {
      const searchUrl = input.searchUrlTemplate.replace('{query}', encodeURIComponent(input.query.value));
      await page.navigate(searchUrl);
      navigatedByTemplate = true;
    }

    const openSearchTargets = asArray(input.openSearch);
    let inputVisible = false;
    if (!navigatedByTemplate && openSearchTargets.length > 0) {
      await clickFirstTarget(page, openSearchTargets, input, collectRecovery);
      if (inputTargets.length > 0) {
        inputVisible = await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
      }
      if (!inputVisible && input.openSearchKeys?.length) {
        const openedWithKeys = await focusAndPressFirstTarget(page, openSearchTargets, input.openSearchKeys);
        if (openedWithKeys && inputTargets.length > 0) {
          inputVisible = await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
        }
      }
    }
    if (!navigatedByTemplate && !inputVisible && inputComboboxTargets.length > 0) {
      await clickFirstTarget(page, inputComboboxTargets, input, collectRecovery);
      if (inputTargets.length > 0) {
        inputVisible = await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
      }
    }

    if (!navigatedByTemplate && !inputVisible && input.openSearchKeysGlobalEnabled && input.openSearchKeysGlobal?.length) {
      await pressKeys(page, input.openSearchKeysGlobal);
      if (inputTargets.length > 0) {
        inputVisible = await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
      }
    }

    if (!navigatedByTemplate && !inputVisible && input.searchUrlTemplate) {
      const searchUrl = input.searchUrlTemplate.replace('{query}', encodeURIComponent(input.query.value));
      await page.navigate(searchUrl);
      navigatedByTemplate = true;
      if (inputTargets.length > 0) {
        await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
      }
    }

    if (!input.query.target && inputTargets.length === 0) {
      throw new AutomationError(ErrorCodes.ElementNotFound, 'Search input target is required');
    }

    const snapshot = await capturePageSnapshot(page);
    snapshotForDiagnostics = snapshot;
    const directNavigateOnly = navigatedByTemplate && input.directNavigateOnly;
    const inputPick = inputTargets.length > 0 ? pickTarget(snapshot, inputTargets) : undefined;
    const resolvedInputTarget = inputPick ?? input.query.target;
    const canSkipInput = directNavigateOnly || (navigatedByTemplate && input.directNavigateOnMissingInput);
    if (!resolvedInputTarget && !canSkipInput) {
      throw new AutomationError(ErrorCodes.ElementNotFound, 'Search input target not found in snapshot');
    }

    const submitPick = submitTargets.length > 0 ? pickTarget(snapshot, submitTargets) : undefined;
    const resolvedSubmitTarget = submitPick ?? input.submit;

    const fillInput = async () => {
      if (!resolvedInputTarget) {
        return;
      }
      const result = await safeFill(page, resolvedInputTarget, input.query.value, {
        trace: input.trace,
        readiness: input.readiness,
        recovery: input.recovery,
        networkObserver: input.networkObserver,
        clear: true
      });
      collectRecovery(result);
    };

    if (!canSkipInput) {
      try {
        await fillInput();
      } catch (error) {
        collectRecoveryFromError(error);
        const shouldRetry = isAutomationError(error)
          && error.code === ErrorCodes.ElementNotFound
          && inputTargets.length > 0;
        if (!shouldRetry) {
          throw error;
        }

        if (openSearchTargets.length > 0) {
          await clickFirstTarget(page, openSearchTargets, input, collectRecovery);
        }
        if (input.openSearchKeys?.length) {
          await focusAndPressFirstTarget(page, openSearchTargets, input.openSearchKeys);
        }
        if (input.openSearchKeysGlobalEnabled && input.openSearchKeysGlobal?.length) {
          await pressKeys(page, input.openSearchKeysGlobal);
        }
        if (input.searchUrlTemplate) {
          const searchUrl = input.searchUrlTemplate.replace('{query}', encodeURIComponent(input.query.value));
          await page.navigate(searchUrl);
        }
        if (inputComboboxTargets.length > 0) {
          await clickFirstTarget(page, inputComboboxTargets, input, collectRecovery);
        }
        if (inputTargets.length > 0) {
          await waitForAnyTarget(page, inputTargets, input.openSearchTimeoutMs ?? 4000);
        }

        await fillInput();
      }
    }
    if (inputOptionTargets.length > 0 || (input.inputOptionPanelSelectors && input.inputOptionPanelSelectors.length > 0)) {
      const clickedOptionTarget = inputOptionTargets.length > 0
        ? await clickFirstTarget(page, inputOptionTargets, input, collectRecovery)
        : undefined;
      if (!clickedOptionTarget) {
        await page.clickOptionByValue(input.query.value, input.inputOptionPanelSelectors);
      }
    }

    const submitMode = input.submitMode ?? 'click';
    const pressEnter = async () => {
      const result = await safePress(page, 'Enter', {
        trace: input.trace,
        recovery: input.recovery,
        networkObserver: input.networkObserver
      });
      collectRecovery(result);
    };

    const clickSubmit = async () => {
      if (!resolvedSubmitTarget) {
        throw new AutomationError(ErrorCodes.ElementNotFound, 'Search submit target is required for click mode');
      }

      const result = await safeClick(page, resolvedSubmitTarget, {
        trace: input.trace,
        readiness: input.readiness,
        recovery: input.recovery,
        networkObserver: input.networkObserver
      });
      collectRecovery(result);
    };

    let submitAttempt: 'click' | 'press' | 'navigate' = 'navigate';
    if (!canSkipInput) {
      if (submitMode === 'pressEnter') {
        await pressEnter();
        submitAttempt = 'press';
      } else if (submitMode === 'auto') {
        if (resolvedSubmitTarget) {
          try {
            await clickSubmit();
            submitAttempt = 'click';
          } catch (error) {
            collectRecoveryFromError(error);
            const shouldFallback = isAutomationError(error)
              && (error.code === ErrorCodes.ElementNotFound
                || error.code === ErrorCodes.ElementNotInteractable
                || error.code === ErrorCodes.ElementObscured);
            if (!shouldFallback) {
              throw error;
            }
            await pressEnter();
            submitAttempt = 'press';
          }
        } else {
          await pressEnter();
          submitAttempt = 'press';
        }
      } else {
        await clickSubmit();
        submitAttempt = 'click';
      }
    }

    if (input.success) {
      const successOptions: WaitForStateOptions = {};
      if (input.successTimeoutMs !== undefined) {
        successOptions.timeoutMs = input.successTimeoutMs;
      }
      if (input.successIntervalMs !== undefined) {
        successOptions.intervalMs = input.successIntervalMs;
      }
      if (input.networkObserver) {
        successOptions.networkObserver = input.networkObserver;
      }
      try {
        await assertState(page, input.success, successOptions);
      } catch (error) {
        if (submitMode === 'auto' && submitAttempt === 'click' && resolvedInputTarget) {
          const refillResult = await safeFill(page, resolvedInputTarget, input.query.value, {
            trace: input.trace,
            readiness: input.readiness,
            recovery: input.recovery,
            networkObserver: input.networkObserver,
            clear: false
          });
          collectRecovery(refillResult);
          await pressEnter();
          await assertState(page, input.success, successOptions);
        } else {
          throw error;
        }
      }
    }

    const inputMatches = resolvedInputTarget
      ? findElementInSnapshot(snapshot.interactiveElements, resolvedInputTarget)
      : [];
    const submitMatches = resolvedSubmitTarget
      ? findElementInSnapshot(snapshot.interactiveElements, resolvedSubmitTarget)
      : [];

    const result: SearchFlowResult = {
      submitMode,
      snapshot: {
        url: snapshot.url,
        title: snapshot.title,
        inputCandidateCount: inputMatches.length,
        submitCandidateCount: submitMatches.length
      }
    };
    const diagnostics = buildFlowDiagnostics();
    if (diagnostics) {
      result.diagnostics = diagnostics;
    }
    if (resolvedInputTarget) {
      result.inputTarget = resolvedInputTarget;
    }
    if (resolvedSubmitTarget) {
      result.submitTarget = resolvedSubmitTarget;
    }

    if (step && input.trace) {
      input.trace.endStep(step, 'success', diagnostics
        ? {
            frameCount: diagnostics.environment.frameCount,
            shadowRootCount: diagnostics.environment.shadowRootCount,
            botSignalCount: diagnostics.bot.signalCount,
            recoveryAttempts: diagnostics.recovery?.attempts ?? 0
          }
        : undefined);
    }

    return result;
  } catch (error) {
    const diagnostics = buildFlowDiagnostics();
    if (diagnostics && isAutomationError(error)) {
      attachFlowDiagnosticsToError(error, diagnostics);
    }
    if (step && input.trace) {
      input.trace.endStep(step, 'failed', {
        error: error instanceof Error ? error.message : error,
        frameCount: diagnostics?.environment.frameCount,
        shadowRootCount: diagnostics?.environment.shadowRootCount,
        botSignalCount: diagnostics?.bot.signalCount,
        recoveryAttempts: diagnostics?.recovery?.attempts ?? 0
      });
    }
    throw error;
  }
};
