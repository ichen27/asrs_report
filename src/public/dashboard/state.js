const INITIAL_MODULE_STATE = {
  loaded: false,
  loading: false,
  requestId: null,
  data: null,
  error: null,
};

export function createDashboardState() {
  const modules = new Map();

  function getModule(id) {
    if (!modules.has(id)) {
      modules.set(id, { ...INITIAL_MODULE_STATE });
    }

    return modules.get(id);
  }

  function startRequest(id, requestId) {
    Object.assign(getModule(id), {
      loading: true,
      requestId,
      error: null,
    });
  }

  function finishRequest(id, requestId, data) {
    const module = getModule(id);
    if (module.requestId !== requestId) {
      return false;
    }

    Object.assign(module, {
      loaded: true,
      loading: false,
      data,
      error: null,
    });
    return true;
  }

  function failRequest(id, requestId, error) {
    const module = getModule(id);
    if (module.requestId !== requestId) {
      return false;
    }

    Object.assign(module, {
      loading: false,
      error,
    });
    return true;
  }

  function invalidate(id) {
    Object.assign(getModule(id), {
      loaded: false,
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
