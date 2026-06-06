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
    const error = new Error('request failed');
    state.startRequest('reports', 'req-1');

    expect(state.failRequest('reports', 'req-1', error)).toBe(true);
    expect(state.getModule('reports')).toEqual({
      loaded: false,
      loading: false,
      requestId: 'req-1',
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
    state.failRequest('reports', 'req-1', new Error('request failed'));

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

  test('invalidate preserves an active request and loading state', () => {
    const state = createDashboardState();
    state.startRequest('initiatives', 'req-1');

    state.invalidate('initiatives');

    expect(state.getModule('initiatives')).toEqual({
      loaded: false,
      loading: true,
      requestId: 'req-1',
      data: null,
      error: null,
    });
  });
});
