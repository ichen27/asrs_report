export const DASHBOARD_CHANNEL = 'asrs-dashboard';
export const DASHBOARD_VERSION = 1;
export const MAX_MESSAGE_BYTES = 1_000_000;

export function createRequest(
  action,
  payload = {},
  requestId = crypto.randomUUID(),
) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    action,
    payload,
  };
}

export function parseRequest(message) {
  if (
    !message
    || typeof message !== 'object'
    || Array.isArray(message)
    || message.channel !== DASHBOARD_CHANNEL
    || message.version !== DASHBOARD_VERSION
    || typeof message.requestId !== 'string'
    || message.requestId.length === 0
    || typeof message.action !== 'string'
    || message.action.length === 0
    || !message.payload
    || typeof message.payload !== 'object'
    || Array.isArray(message.payload)
  ) {
    throw new Error('INVALID_REQUEST');
  }

  let serialized;
  try {
    serialized = JSON.stringify(message);
  } catch {
    throw new Error('INVALID_REQUEST');
  }

  if (new TextEncoder().encode(serialized).byteLength > MAX_MESSAGE_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }

  return message;
}

export function createSuccess(requestId, data) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    ok: true,
    data,
  };
}

export function createFailure(requestId, code, message) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    ok: false,
    error: { code, message },
  };
}
