const INITIAL_MODULE_STATE = {
  loaded: false,
  loading: false,
  requestId: null,
  data: null,
  error: null,
};

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function cloneAndFreeze(value, ancestors = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (ancestors.has(value)) {
    throw new TypeError('INVALID_BRIDGE_VALUE');
  }
  ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      return Object.freeze(value.map((item) => cloneAndFreeze(item, ancestors)));
    }

    if (value instanceof Error) {
      const clone = Object.fromEntries(
        Object.entries(value).map(([key, nestedValue]) => (
          [key, cloneAndFreeze(nestedValue, ancestors)]
        )),
      );
      clone.name = value.name;
      clone.message = value.message;
      if (value.stack !== undefined) {
        clone.stack = value.stack;
      }
      if ('code' in value) {
        clone.code = cloneAndFreeze(value.code, ancestors);
      }
      return Object.freeze(clone);
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('INVALID_BRIDGE_VALUE');
    }

    const clone = Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => (
        [key, cloneAndFreeze(nestedValue, ancestors)]
      )),
    );
    return Object.freeze(clone);
  } finally {
    ancestors.delete(value);
  }
}

export function createDashboardState() {
  const modules = new Map();

  function getMutableModule(id) {
    if (!modules.has(id)) {
      modules.set(id, { ...INITIAL_MODULE_STATE });
    }

    return modules.get(id);
  }

  function getModule(id) {
    if (!isNonEmptyString(id)) {
      throw new TypeError('INVALID_MODULE_ID');
    }

    return cloneAndFreeze(getMutableModule(id));
  }

  function startRequest(id, requestId) {
    if (!isNonEmptyString(id)) {
      throw new TypeError('INVALID_MODULE_ID');
    }
    if (!isNonEmptyString(requestId)) {
      throw new TypeError('INVALID_REQUEST_ID');
    }

    Object.assign(getMutableModule(id), {
      loading: true,
      requestId,
      error: null,
    });
  }

  function finishRequest(id, requestId, data) {
    if (!isNonEmptyString(id) || !isNonEmptyString(requestId)) {
      return false;
    }

    const module = modules.get(id);
    if (!module || !module.loading || module.requestId !== requestId) {
      return false;
    }

    Object.assign(module, {
      loaded: true,
      loading: false,
      requestId: null,
      data: cloneAndFreeze(data),
      error: null,
    });
    return true;
  }

  function failRequest(id, requestId, error) {
    if (!isNonEmptyString(id) || !isNonEmptyString(requestId)) {
      return false;
    }

    const module = modules.get(id);
    if (!module || !module.loading || module.requestId !== requestId) {
      return false;
    }

    Object.assign(module, {
      loading: false,
      requestId: null,
      error: cloneAndFreeze(error),
    });
    return true;
  }

  function invalidate(id) {
    if (!isNonEmptyString(id)) {
      throw new TypeError('INVALID_MODULE_ID');
    }

    Object.assign(getMutableModule(id), {
      loaded: false,
      loading: false,
      requestId: null,
      data: null,
    });
  }

  return {
    getModule,
    startRequest,
    finishRequest,
    failRequest,
    invalidate,
  };
}
