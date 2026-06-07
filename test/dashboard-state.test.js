import { describe, expect, test } from 'vitest';
import { createDashboardState } from '../src/public/dashboard/state.js';

describe('dashboard state', () => {
  test('lazily initializes a module with the default shape', () => {
    const state = createDashboardState();

    expect(state.getModule('reports')).toEqual({
      loaded: false,
      loading: false,
      requestId: null,
      data: null,
      error: null,
    });
  });

  test('ignores stale responses for a replaced request', () => {
    const state = createDashboardState();
    state.startRequest('reports', 'req-old');
    state.startRequest('reports', 'req-new');

    expect(state.finishRequest('reports', 'req-old', { reports: ['old'] })).toBe(false);
    expect(state.finishRequest('reports', 'req-new', { reports: ['new'] })).toBe(true);
    expect(state.getModule('reports').data).toEqual({ reports: ['new'] });
  });

  test('records an error for the current request', () => {
    const state = createDashboardState();
    const error = { message: 'request failed', details: { retryable: true } };
    state.startRequest('reports', 'req-1');

    expect(state.failRequest('reports', 'req-1', error)).toBe(true);
    expect(state.getModule('reports')).toEqual({
      loaded: false,
      loading: false,
      requestId: null,
      data: null,
      error,
    });
  });

  test('ignores an error from a stale request without mutation', () => {
    const state = createDashboardState();
    state.startRequest('reports', 'req-old');
    state.startRequest('reports', 'req-new');
    const beforeFailure = { ...state.getModule('reports') };

    expect(state.failRequest('reports', 'req-old', new Error('stale failure'))).toBe(false);
    expect(state.getModule('reports')).toEqual(beforeFailure);
  });

  test('startRequest clears a prior error', () => {
    const state = createDashboardState();
    state.startRequest('reports', 'req-1');
    state.failRequest('reports', 'req-1', { message: 'request failed' });

    state.startRequest('reports', 'req-2');

    expect(state.getModule('reports').error).toBeNull();
    expect(state.getModule('reports').loading).toBe(true);
    expect(state.getModule('reports').requestId).toBe('req-2');
  });

  test('invalidates module data after a mutation', () => {
    const state = createDashboardState();
    state.startRequest('initiatives', 'req-1');
    state.finishRequest('initiatives', 'req-1', { initiatives: [] });
    state.invalidate('initiatives');

    expect(state.getModule('initiatives').loaded).toBe(false);
    expect(state.getModule('initiatives').data).toBeNull();
  });

  test('invalidate retires an active request and rejects its response', () => {
    const state = createDashboardState();
    state.startRequest('initiatives', 'req-1');

    state.invalidate('initiatives');

    expect(state.getModule('initiatives')).toEqual({
      loaded: false,
      loading: false,
      requestId: null,
      data: null,
      error: null,
    });
    expect(state.finishRequest('initiatives', 'req-1', { initiatives: ['stale'] }))
      .toBe(false);
    expect(state.getModule('initiatives').data).toBeNull();
  });

  test('rejects duplicate success messages after clearing the active token', () => {
    const state = createDashboardState();
    state.startRequest('reports', 'req-1');

    expect(state.finishRequest('reports', 'req-1', { reports: ['first'] })).toBe(true);
    expect(state.finishRequest('reports', 'req-1', { reports: ['duplicate'] })).toBe(false);
    expect(state.getModule('reports').requestId).toBeNull();
    expect(state.getModule('reports').data).toEqual({ reports: ['first'] });
  });

  test('rejects duplicate failure messages after clearing the active token', () => {
    const state = createDashboardState();
    state.startRequest('reports', 'req-1');

    expect(state.failRequest('reports', 'req-1', { message: 'first' })).toBe(true);
    expect(state.failRequest('reports', 'req-1', { message: 'duplicate' })).toBe(false);
    expect(state.getModule('reports').requestId).toBeNull();
    expect(state.getModule('reports').error).toEqual({ message: 'first' });
  });

  test('rejects null terminal tokens when no request is active', () => {
    const state = createDashboardState();
    state.getModule('reports');

    expect(state.finishRequest('reports', null, { reports: [] })).toBe(false);
    expect(state.failRequest('reports', null, { message: 'failure' })).toBe(false);
  });

  test('unknown module callbacks return false without creating module state', () => {
    const state = createDashboardState();

    expect(state.finishRequest('unknown', 'req-1', { value: true })).toBe(false);
    expect(state.failRequest('unknown', 'req-1', { message: 'failure' })).toBe(false);

    expect(state.getModule('unknown')).toEqual({
      loaded: false,
      loading: false,
      requestId: null,
      data: null,
      error: null,
    });
  });

  test.each([null, undefined, '', '   ', 42, {}, []])(
    'getModule rejects malformed module ID %j',
    (id) => {
      const state = createDashboardState();

      expect(() => state.getModule(id)).toThrow('INVALID_MODULE_ID');
    },
  );

  test.each([null, undefined, '', '   ', 42, {}, []])(
    'startRequest rejects malformed module ID %j',
    (id) => {
      const state = createDashboardState();

      expect(() => state.startRequest(id, 'req-1')).toThrow('INVALID_MODULE_ID');
    },
  );

  test.each([null, undefined, '', '   ', 42, {}, []])(
    'startRequest rejects malformed request ID %j',
    (requestId) => {
      const state = createDashboardState();

      expect(() => state.startRequest('reports', requestId)).toThrow('INVALID_REQUEST_ID');
    },
  );

  test.each([null, undefined, '', '   ', 42, {}, []])(
    'terminal callbacks reject malformed module ID %j',
    (id) => {
      const state = createDashboardState();

      expect(state.finishRequest(id, 'req-1', { reports: [] })).toBe(false);
      expect(state.failRequest(id, 'req-1', { message: 'failure' })).toBe(false);
    },
  );

  test.each([null, undefined, '', '   ', 42, {}, []])(
    'terminal callbacks reject malformed request ID %j',
    (requestId) => {
      const state = createDashboardState();
      state.startRequest('reports', 'req-1');

      expect(state.finishRequest('reports', requestId, { reports: [] })).toBe(false);
      expect(state.failRequest('reports', requestId, { message: 'failure' })).toBe(false);
    },
  );

  test('returned envelopes and nested data cannot mutate stored state', () => {
    const state = createDashboardState();
    const data = {
      reports: [{ id: 'report-1', tags: ['original'] }],
    };
    state.startRequest('reports', 'req-1');
    state.finishRequest('reports', 'req-1', data);
    data.reports[0].tags.push('input mutation');
    const snapshot = state.getModule('reports');

    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.data.reports[0].tags)).toBe(true);
    expect(() => {
      snapshot.loaded = false;
    }).toThrow(TypeError);
    expect(() => {
      snapshot.data.reports[0].tags.push('mutated');
    }).toThrow(TypeError);
    expect(state.getModule('reports')).toEqual({
      loaded: true,
      loading: false,
      requestId: null,
      data: { reports: [{ id: 'report-1', tags: ['original'] }] },
      error: null,
    });
  });

  test('input and returned errors cannot mutate stored state', () => {
    const state = createDashboardState();
    const error = { message: 'failure', details: { codes: ['E1'] } };
    state.startRequest('reports', 'req-1');
    state.failRequest('reports', 'req-1', error);

    error.details.codes.push('E2');
    const snapshot = state.getModule('reports');
    expect(Object.isFrozen(snapshot.error.details)).toBe(true);
    expect(() => {
      snapshot.error.details.codes.push('E3');
    }).toThrow(TypeError);
    expect(state.getModule('reports').error).toEqual({
      message: 'failure',
      details: { codes: ['E1'] },
    });
  });

  test('stores a native Error as an isolated immutable plain snapshot', () => {
    const state = createDashboardState();
    const error = new Error('request failed');
    error.code = 'REPORT_FAILURE';
    error.details = { retryable: true, causes: ['timeout'] };
    state.startRequest('reports', 'req-1');

    expect(state.failRequest('reports', 'req-1', error)).toBe(true);
    error.message = 'caller mutation';
    error.code = 'MUTATED';
    error.details.causes.push('caller mutation');

    const snapshot = state.getModule('reports').error;
    expect(Object.getPrototypeOf(snapshot)).toBe(Object.prototype);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.details.causes)).toBe(true);
    expect(snapshot).toMatchObject({
      name: 'Error',
      message: 'request failed',
      code: 'REPORT_FAILURE',
      details: { retryable: true, causes: ['timeout'] },
    });
    expect(snapshot.stack).toEqual(expect.any(String));
    expect(() => {
      snapshot.details.causes.push('snapshot mutation');
    }).toThrow(TypeError);
    expect(state.getModule('reports').error).toMatchObject({
      name: 'Error',
      message: 'request failed',
      code: 'REPORT_FAILURE',
      details: { retryable: true, causes: ['timeout'] },
    });
  });

  test('rejects cyclic success data with INVALID_BRIDGE_VALUE', () => {
    const state = createDashboardState();
    const data = { reports: [] };
    data.self = data;
    state.startRequest('reports', 'req-1');

    expect(() => state.finishRequest('reports', 'req-1', data))
      .toThrowError(new TypeError('INVALID_BRIDGE_VALUE'));
  });

  test('rejects cyclic error fields with INVALID_BRIDGE_VALUE', () => {
    const state = createDashboardState();
    const error = new Error('request failed');
    error.details = {};
    error.details.error = error;
    state.startRequest('reports', 'req-1');

    expect(() => state.failRequest('reports', 'req-1', error))
      .toThrowError(new TypeError('INVALID_BRIDGE_VALUE'));
  });
});
