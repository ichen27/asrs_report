export const DASHBOARD_CHANNEL = 'asrs-dashboard';
export const DASHBOARD_VERSION = 1;
export const MAX_MESSAGE_BYTES = 1_000_000;

function browserCrypto() {
  if (typeof crypto !== 'undefined') {
    return crypto;
  }
  return null;
}

export function generateRequestId(cryptoProvider = browserCrypto()) {
  if (typeof cryptoProvider?.randomUUID === 'function') {
    return cryptoProvider.randomUUID();
  }
  if (typeof cryptoProvider?.getRandomValues !== 'function') {
    throw new Error('CRYPTO_UNAVAILABLE');
  }

  const bytes = new Uint8Array(16);
  cryptoProvider.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));

  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10).join(''),
  ].join('-');
}

export function createRequest(
  action,
  payload = {},
  requestId = generateRequestId(),
) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    action,
    payload,
  };
}

function isJsonValue(value, ancestors = new WeakSet()) {
  if (
    value === null
    || typeof value === 'boolean'
    || typeof value === 'string'
  ) {
    return true;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value);
  }

  if (typeof value !== 'object' || ancestors.has(value)) {
    return false;
  }

  ancestors.add(value);
  let valid;

  if (Array.isArray(value)) {
    valid = true;
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value) || !isJsonValue(value[index], ancestors)) {
        valid = false;
        break;
      }
    }
  } else {
    const prototype = Object.getPrototypeOf(value);
    valid = (prototype === Object.prototype || prototype === null)
      && Reflect.ownKeys(value).every((key) => {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        return typeof key === 'string'
          && descriptor.enumerable
          && 'value' in descriptor
          && isJsonValue(descriptor.value, ancestors);
      });
  }

  ancestors.delete(value);
  return valid;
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
    || !isJsonValue(message)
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
