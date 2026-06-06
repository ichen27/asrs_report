import { describe, expect, test } from 'vitest';
import {
  createRequest,
  createSuccess,
  createFailure,
  parseRequest,
} from '../src/public/dashboard-protocol.js';

describe('dashboard protocol', () => {
  test('creates and parses a versioned request', () => {
    const request = createRequest('initiatives.list', { page: 1 }, 'req-1');
    expect(parseRequest(request)).toEqual({
      channel: 'asrs-dashboard',
      version: 1,
      requestId: 'req-1',
      action: 'initiatives.list',
      payload: { page: 1 },
    });
  });

  test('rejects malformed and oversized requests', () => {
    expect(() => parseRequest({ action: 'initiatives.list' }))
      .toThrow('INVALID_REQUEST');
    expect(() => parseRequest({
      channel: 'asrs-dashboard',
      version: 1,
      requestId: 'req-2',
      action: 'import.preview',
      payload: { fileContent: 'x'.repeat(1_000_001) },
    })).toThrow('PAYLOAD_TOO_LARGE');
  });

  test('creates correlated success and failure responses', () => {
    expect(createSuccess('req-1', { items: [] })).toMatchObject({
      requestId: 'req-1',
      ok: true,
    });
    expect(createFailure('req-2', 'FORBIDDEN', 'Access denied')).toMatchObject({
      requestId: 'req-2',
      ok: false,
      error: { code: 'FORBIDDEN', message: 'Access denied' },
    });
  });
});
