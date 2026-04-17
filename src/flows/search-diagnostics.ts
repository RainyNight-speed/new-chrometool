import type { PageSnapshot } from '../snapshot/types';
import type {
  FlowRecoveryDiagnostics,
  SearchBotDiagnostics,
  SearchBotSignal,
  SearchEnvironmentDiagnostics,
  SearchFlowDiagnostics
} from './types';

interface BotKeywordSpec {
  keyword: string;
  tokens: string[];
}

const BOT_KEYWORDS: BotKeywordSpec[] = [
  { keyword: 'captcha', tokens: ['captcha', '验证码', '图形验证码', '拼图验证'] },
  { keyword: 'challenge', tokens: ['challenge', '安全验证', '人机验证', '滑块'] },
  { keyword: 'anti_spider', tokens: ['antispider', 'anti-spider', '访问频繁', 'robot check'] }
];

const normalizeText = (value?: string): string => (value ?? '').replace(/\s+/g, ' ').trim();

const detectKeywords = (text: string): string[] => {
  const normalized = text.toLowerCase();
  const matched: string[] = [];
  for (const spec of BOT_KEYWORDS) {
    if (spec.tokens.some((token) => normalized.includes(token.toLowerCase()))) {
      matched.push(spec.keyword);
    }
  }
  return matched;
};

const dedupeSignals = (signals: SearchBotSignal[]): SearchBotSignal[] => {
  const unique = new Set<string>();
  const result: SearchBotSignal[] = [];
  for (const signal of signals) {
    const key = `${signal.source}|${signal.keyword}|${signal.text}`;
    if (unique.has(key)) {
      continue;
    }
    unique.add(key);
    result.push(signal);
  }
  return result;
};

export const buildSearchEnvironmentDiagnostics = (snapshot: PageSnapshot): SearchEnvironmentDiagnostics => {
  const frameCount = snapshot.frames.length;
  const shadowRootCount = snapshot.shadowRoots.length;
  return {
    frameCount,
    shadowRootCount,
    overlayCount: snapshot.overlays.length,
    loadingIndicatorCount: snapshot.loadingIndicators.length,
    hasIframe: frameCount > 0,
    hasShadowDom: shadowRootCount > 0,
    hasComplexDom: frameCount > 0 || shadowRootCount > 0
  };
};

export const buildSearchBotDiagnostics = (snapshot: PageSnapshot): SearchBotDiagnostics => {
  const signals: SearchBotSignal[] = [];
  const pushSignals = (source: SearchBotSignal['source'], text: string) => {
    const normalized = normalizeText(text);
    if (!normalized) {
      return;
    }
    for (const keyword of detectKeywords(normalized)) {
      signals.push({ source, keyword, text: normalized });
    }
  };

  pushSignals('url', snapshot.url);
  pushSignals('title', snapshot.title);
  for (const overlay of snapshot.overlays) {
    pushSignals('overlay', overlay.text ?? '');
  }
  for (const loading of snapshot.loadingIndicators) {
    pushSignals('loading', loading.text ?? '');
  }

  const deduped = dedupeSignals(signals);
  return {
    suspected: deduped.length > 0,
    signalCount: deduped.length,
    signals: deduped
  };
};

export const buildSearchFlowDiagnostics = (
  snapshot: PageSnapshot,
  recovery?: FlowRecoveryDiagnostics
): SearchFlowDiagnostics => {
  const diagnostics: SearchFlowDiagnostics = {
    environment: buildSearchEnvironmentDiagnostics(snapshot),
    bot: buildSearchBotDiagnostics(snapshot)
  };
  if (recovery) {
    diagnostics.recovery = recovery;
  }
  return diagnostics;
};
