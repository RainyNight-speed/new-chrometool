import type { PageSession } from '../cdp/page-session';
import { capturePageSnapshot } from '../snapshot/capture-page-snapshot';
import { findElementInSnapshot } from '../locator/find-element';
import type { WaitForStateOptions, WaitForStateResult, StateCondition } from './types';

const matchesText = (value: string, expected: string, mode: 'includes' | 'equals' = 'includes'): boolean => {
  const normalizedValue = value.trim().toLowerCase();
  const normalizedExpected = expected.trim().toLowerCase();
  if (mode === 'equals') {
    return normalizedValue === normalizedExpected;
  }
  return normalizedValue.includes(normalizedExpected);
};

export const waitForState = async (
  page: PageSession,
  condition: StateCondition,
  options: WaitForStateOptions = {}
): Promise<WaitForStateResult> => {
  const timeoutMs = options.timeoutMs ?? 10000;
  const intervalMs = options.intervalMs ?? 500;
  const startedAt = Date.now();
  let lastObservation: unknown;
  let lastBusyAt = Date.now();

  const checkOnce = async (target: StateCondition): Promise<{ ok: boolean; lastObservation?: unknown }> => {
    if (target.kind === 'all') {
      const conditions = target.conditions ?? [];
      if (conditions.length === 0) {
        return { ok: false, lastObservation: { kind: 'all', reason: 'empty' } };
      }
      const observations: unknown[] = [];
      for (const item of conditions) {
        const result = await checkOnce(item);
        observations.push(result.lastObservation);
        if (!result.ok) {
          return { ok: false, lastObservation: { kind: 'all', observations } };
        }
      }
      return { ok: true, lastObservation: { kind: 'all', observations } };
    }

    if (target.kind === 'any') {
      const conditions = target.conditions ?? [];
      if (conditions.length === 0) {
        return { ok: false, lastObservation: { kind: 'any', reason: 'empty' } };
      }
      const observations: unknown[] = [];
      for (let index = 0; index < conditions.length; index += 1) {
        const result = await checkOnce(conditions[index]!);
        observations.push(result.lastObservation);
        if (result.ok) {
          return { ok: true, lastObservation: { kind: 'any', matchedIndex: index, observations } };
        }
      }
      return { ok: false, lastObservation: { kind: 'any', observations } };
    }

    if (target.kind === 'text') {
      const bodyText = await page.evaluate<string>('document.body ? document.body.innerText : ""');
      const matched = matchesText(bodyText, target.text, target.mode);
      if ((target.state ?? 'present') === 'present' && matched) {
        return { ok: true, lastObservation: bodyText };
      }
      if ((target.state ?? 'present') === 'absent' && !matched) {
        return { ok: true, lastObservation: bodyText };
      }
      return { ok: false, lastObservation: bodyText };
    }

    if (target.kind === 'url') {
      const url = await page.getUrl();
      const matched = matchesText(url, target.url, target.mode);
      return { ok: matched, lastObservation: url };
    }

    if (target.kind === 'title') {
      const title = await page.getTitle();
      const matched = matchesText(title, target.title, target.mode);
      return { ok: matched, lastObservation: title };
    }

    if (target.kind === 'element') {
      const snapshot = await capturePageSnapshot(page);
      const matches = findElementInSnapshot(snapshot.interactiveElements, target.target);
      const first = matches[0];
      const hasMatch = matches.length > 0;
      const isVisible = first ? first.element.visible : false;
      if (target.state === 'hidden') {
        return { ok: !hasMatch || !isVisible, lastObservation: first };
      }
      return { ok: hasMatch && isVisible, lastObservation: first };
    }

    if (target.kind === 'media') {
      const mediaState = await page.evaluate<{
        ok: boolean;
        paused: boolean;
        ended: boolean;
        duration: number;
        currentTime: number;
        readyState: number;
        source?: string;
      }>(`(() => {
        const readVideo = (doc) => {
          if (!doc || !doc.querySelector) return null;
          const video = doc.querySelector('video');
          if (!video) return null;
          return {
            ok: true,
            paused: !!video.paused,
            ended: !!video.ended,
            duration: Number.isFinite(video.duration) ? video.duration : 0,
            currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
            readyState: Number.isFinite(video.readyState) ? video.readyState : 0
          };
        };
        const direct = readVideo(document);
        if (direct) return { ...direct, source: 'document' };
        const frames = Array.from(document.querySelectorAll('iframe'));
        for (const frame of frames) {
          try {
            const doc = frame.contentDocument;
            const state = readVideo(doc);
            if (state) return { ...state, source: 'iframe' };
          } catch (e) {
            // cross-origin, ignore
          }
        }
        return { ok: false, paused: false, ended: false, duration: 0, currentTime: 0, readyState: 0 };
      })()`);
      const desired = target.state ?? 'ready';
      const minSeconds = target.minProgressSeconds ?? 0;
      const minRatio = target.minProgressRatio ?? 0;
      if (!mediaState.ok) {
        return { ok: false, lastObservation: mediaState };
      }
      const progressOk = mediaState.currentTime >= minSeconds;
      const ratioOk = minRatio <= 0 || (mediaState.duration > 0 && mediaState.currentTime / mediaState.duration >= minRatio);
      if (!progressOk || !ratioOk) {
        return { ok: false, lastObservation: mediaState };
      }
      if (desired === 'playing') {
        return { ok: !mediaState.paused && !mediaState.ended, lastObservation: mediaState };
      }
      if (desired === 'paused') {
        return { ok: mediaState.paused, lastObservation: mediaState };
      }
      if (desired === 'ended') {
        return { ok: mediaState.ended, lastObservation: mediaState };
      }
      const ready = mediaState.readyState >= 2 || mediaState.duration > 0 || mediaState.currentTime > 0;
      return { ok: ready, lastObservation: mediaState };
    }

    if (target.kind === 'networkIdle') {
      const observer = options.networkObserver;
      if (!observer) {
        return { ok: false, lastObservation: { error: 'networkObserver missing' } };
      }
      const pending = observer.getPending().length;
      const pendingMax = target.pendingMax ?? 0;
      if (pending > pendingMax) {
        lastBusyAt = Date.now();
      }
      const stableMs = target.stableMs ?? 300;
      const ok = pending <= pendingMax && Date.now() - lastBusyAt >= stableMs;
      return { ok, lastObservation: { pending } };
    }

    if (target.kind === 'modal') {
      const modalCheck = await page.evaluate<{ exists: boolean }>(`(() => {
        const selector = ${JSON.stringify(target.selector ?? '')};
        const text = ${JSON.stringify(target.text ?? '')};
        const candidates = selector
          ? Array.from(document.querySelectorAll(selector))
          : Array.from(document.querySelectorAll('[role="dialog"], .modal, .drawer'));
        const matched = candidates.filter((el) => {
          if (!text) return true;
          const content = (el.innerText || el.textContent || '').toLowerCase();
          return content.includes(text.toLowerCase());
        });
        return { exists: matched.length > 0 };
      })()`);
      const state = target.state ?? 'open';
      if (state === 'open' && modalCheck.exists) {
        return { ok: true, lastObservation: modalCheck };
      }
      if (state === 'closed' && !modalCheck.exists) {
        return { ok: true, lastObservation: modalCheck };
      }
      return { ok: false, lastObservation: modalCheck };
    }

    if (target.kind === 'formError') {
      const errorCheck = await page.evaluate<{ exists: boolean }>(`(() => {
        const selector = ${JSON.stringify(target.selector ?? '')};
        const text = ${JSON.stringify(target.text ?? '')};
        const selectors = selector
          ? selector
          : '[aria-invalid="true"], .error, .field-error, [role="alert"]';
        const candidates = Array.from(document.querySelectorAll(selectors));
        const matched = candidates.filter((el) => {
          if (!text) return true;
          const content = (el.innerText || el.textContent || '').toLowerCase();
          return content.includes(text.toLowerCase());
        });
        return { exists: matched.length > 0 };
      })()`);
      return { ok: errorCheck.exists, lastObservation: errorCheck };
    }

    if (target.kind === 'success') {
      const successCheck = await page.evaluate<{ exists: boolean }>(`(() => {
        const selector = ${JSON.stringify(target.selector ?? '')};
        const text = ${JSON.stringify(target.text ?? '')};
        const selectors = selector
          ? selector
          : '[role="status"], .success, .toast-success, [data-success="true"]';
        const candidates = Array.from(document.querySelectorAll(selectors));
        const matched = candidates.filter((el) => {
          if (!text) return true;
          const content = (el.innerText || el.textContent || '').toLowerCase();
          return content.includes(text.toLowerCase());
        });
        return { exists: matched.length > 0 };
      })()`);
      return { ok: successCheck.exists, lastObservation: successCheck };
    }

    return { ok: false };
  };

  while (Date.now() - startedAt < timeoutMs) {
    const result = await checkOnce(condition);
    lastObservation = result.lastObservation;
    if (result.ok) {
      return { ok: true, elapsedMs: Date.now() - startedAt, lastObservation };
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  return { ok: false, elapsedMs: Date.now() - startedAt, lastObservation };
};
