import { describe, expect, it } from 'vitest';
import { ErrorCodes } from '../../src/shared/error-codes';
import { AutomationError } from '../../src/shared/errors';
import { sanitizeErrorDetails } from '../../src/shared/error-redaction';

describe('error redaction', () => {
  it('redacts credential-like keys and URL/query values in error details', () => {
    const error = new AutomationError(ErrorCodes.Timeout, 'timeout', {
      requestUrl: 'https://example.com/search?q=keyword&token=abc123',
      password: 'top-secret',
      nested: {
        authorization: 'Bearer abc.def',
        query: 'foo=1&bar=2'
      },
      messageLike: 'token=abc123 next=ok'
    });

    const details = error.details as Record<string, unknown>;
    expect(details.password).toBe('[REDACTED]');
    expect(String(details.requestUrl)).toContain('q=%5BREDACTED%5D');
    expect(String(details.requestUrl)).toContain('token=%5BREDACTED%5D');
    expect((details.nested as Record<string, unknown>).authorization).toBe('[REDACTED]');
    expect((details.nested as Record<string, unknown>).query).toBe('foo=%5BREDACTED%5D&bar=%5BREDACTED%5D');
    expect(details.messageLike).toBe('token=[REDACTED] next=ok');
  });

  it('handles circular objects during sanitization', () => {
    const root: Record<string, unknown> = {
      apiKey: 'secret-key'
    };
    root.self = root;

    const sanitized = sanitizeErrorDetails(root);
    expect((sanitized as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect((sanitized as Record<string, unknown>).self).toBe('[Circular]');
  });
});

