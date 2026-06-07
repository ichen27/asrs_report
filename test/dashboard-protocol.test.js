import { describe, expect, test } from 'vitest';
import {
  createRequest,
  createSuccess,
  createFailure,
  generateRequestId,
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

  test.each([
    ['non-plain object', new Map([['key', 'value']])],
    ['undefined property', { value: undefined }],
    ['non-finite number', { value: Number.POSITIVE_INFINITY }],
    ['sparse array entry', { items: Array(1) }],
  ])('rejects JSON-incompatible payloads with a %s', (_description, payload) => {
    expect(() => parseRequest(createRequest('payload.check', payload, 'req-json')))
      .toThrow('INVALID_REQUEST');
  });

  test('rejects cyclic payloads', () => {
    const payload = {};
    payload.self = payload;

    expect(() => parseRequest(createRequest('payload.check', payload, 'req-cycle')))
      .toThrow('INVALID_REQUEST');
  });

  test('measures serialized request size in UTF-8 bytes', () => {
    const request = createRequest(
      'payload.check',
      { value: '' },
      'req-multibyte',
    );
    const emptySize = new TextEncoder().encode(JSON.stringify(request)).byteLength;
    const remainingBytes = 1_000_000 - emptySize;
    request.payload.value = `${'é'.repeat(Math.floor(remainingBytes / 2))}${
      remainingBytes % 2 ? 'a' : ''
    }`;

    expect(parseRequest(request)).toBe(request);

    request.payload.value += 'é';
    expect(() => parseRequest(request)).toThrow('PAYLOAD_TOO_LARGE');
  });

  test('generates a default request ID', () => {
    expect(createRequest('initiatives.list').requestId)
      .toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test('falls back to random values when randomUUID is unavailable', () => {
    const cryptoProvider = {
      getRandomValues(bytes) {
        bytes.set(Array.from({ length: bytes.length }, (_, index) => index));
        return bytes;
      },
    };

    expect(generateRequestId(cryptoProvider))
      .toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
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
