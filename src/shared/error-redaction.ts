const REDACTED_VALUE = '[REDACTED]';

const SENSITIVE_KEY_PATTERN = /(^|[_-])(password|passwd|pwd|token|secret|api[_-]?key|authorization|cookie|credential|access[_-]?token|refresh[_-]?token)($|[_-])/i;

const CREDENTIAL_ASSIGNMENT_PATTERN = /((?:password|passwd|pwd|token|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|cookie|credential)\s*=\s*)([^&\s]+)/gi;

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return !!value && typeof value === 'object' && !Array.isArray(value);
};

const isLikelyQueryString = (value: string): boolean => {
  if (value.length < 3) {
    return false;
  }
  const raw = value.startsWith('?') ? value.slice(1) : value;
  return raw.includes('=') && raw.includes('&');
};

const redactQueryString = (rawQuery: string): string => {
  const query = rawQuery.startsWith('?') ? rawQuery.slice(1) : rawQuery;
  const params = new URLSearchParams(query);
  const redacted = new URLSearchParams();
  for (const [key] of params.entries()) {
    redacted.append(key, REDACTED_VALUE);
  }
  const prefix = rawQuery.startsWith('?') ? '?' : '';
  return `${prefix}${redacted.toString()}`;
};

const redactUrlQuery = (value: string): string => {
  if (isLikelyQueryString(value)) {
    return redactQueryString(value);
  }
  try {
    const parsed = new URL(value);
    if (!parsed.search || parsed.search.length <= 1) {
      return value.replace(CREDENTIAL_ASSIGNMENT_PATTERN, `$1${REDACTED_VALUE}`);
    }
    const params = parsed.searchParams;
    for (const key of params.keys()) {
      params.set(key, REDACTED_VALUE);
    }
    parsed.search = params.toString();
    return parsed.toString();
  } catch {
    return value.replace(CREDENTIAL_ASSIGNMENT_PATTERN, `$1${REDACTED_VALUE}`);
  }
};

const sanitizeValue = (value: unknown, keyHint: string | undefined, seen: WeakSet<object>): unknown => {
  if (typeof value === 'string') {
    if (keyHint && SENSITIVE_KEY_PATTERN.test(keyHint)) {
      return REDACTED_VALUE;
    }
    return redactUrlQuery(value);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, keyHint, seen));
  }

  if (!isRecord(value)) {
    return value;
  }

  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    result[key] = sanitizeValue(nested, key, seen);
  }
  return result;
};

export const sanitizeErrorDetails = <T>(details: T): T => {
  return sanitizeValue(details, undefined, new WeakSet<object>()) as T;
};

