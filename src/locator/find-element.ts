import type { InteractiveElement, LocatorMatch, TargetDescriptor } from './types';

const normalize = (value?: string): string => {
  return (value ?? '').trim().toLowerCase();
};

const compact = (value?: string): string => {
  return normalize(value).replace(/\s+/g, '');
};

const editDistance = (left: string, right: string): number => {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const dp = Array.from({ length: rows }, () => Array<number>(cols).fill(0));

  for (let i = 0; i < rows; i += 1) {
    dp[i]![0] = i;
  }
  for (let j = 0; j < cols; j += 1) {
    dp[0]![j] = j;
  }

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost
      );
    }
  }

  return dp[rows - 1]![cols - 1]!;
};

const scoreStringMatch = (target: string, candidate?: string): number => {
  if (!target || !candidate) {
    return 0;
  }
  const normalizedTarget = normalize(target);
  const normalizedCandidate = normalize(candidate);
  const compactTarget = compact(target);
  const compactCandidate = compact(candidate);
  if (!normalizedTarget || !normalizedCandidate) {
    return 0;
  }
  if (normalizedCandidate === normalizedTarget) {
    return 30;
  }
  if (compactTarget && compactCandidate && compactCandidate === compactTarget) {
    return 30;
  }
  if (normalizedCandidate.includes(normalizedTarget)) {
    return 15;
  }
  if (compactTarget && compactCandidate && compactCandidate.includes(compactTarget)) {
    return 15;
  }
  if (compactTarget && compactCandidate) {
    const distance = editDistance(compactTarget, compactCandidate);
    if (distance <= 2) {
      return 10;
    }
  }
  return 0;
};

export const findElementInSnapshot = (
  interactiveElements: InteractiveElement[],
  target: TargetDescriptor
): LocatorMatch[] => {
  const matches: LocatorMatch[] = [];

  for (const element of interactiveElements) {
    let score = 0;
    const reasons: string[] = [];

    if (target.selector && element.selector === target.selector) {
      score += 100;
      reasons.push('selector');
    }

    if (target.role && normalize(element.role) === normalize(target.role)) {
      score += 30;
      reasons.push('role');
    }

    const textScore = scoreStringMatch(target.text ?? '', element.text) +
      scoreStringMatch(target.text ?? '', element.name);
    if (textScore > 0) {
      score += textScore;
      reasons.push('text');
    }

    const labelScore = scoreStringMatch(target.label ?? '', element.label);
    if (labelScore > 0) {
      score += labelScore;
      reasons.push('label');
    }

    const placeholderScore = scoreStringMatch(target.placeholder ?? '', element.placeholder);
    if (placeholderScore > 0) {
      score += placeholderScore;
      reasons.push('placeholder');
    }

    const contextScore = scoreStringMatch(target.contextText ?? '', element.context?.sectionText);
    if (contextScore > 0) {
      score += contextScore;
      reasons.push('context');
    }

    if (target.type && normalize(element.type) === normalize(target.type)) {
      score += 10;
      reasons.push('type');
    }

    if (score > 0) {
      matches.push({ element, score, reasons });
    }
  }

  return matches.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const aVisible = Boolean(a.element.visible);
    const bVisible = Boolean(b.element.visible);
    if (aVisible === bVisible) {
      return 0;
    }
    return aVisible ? -1 : 1;
  });
};
