const secrets = new Map();

export function setSecret(name, value) {
  if (value == null) secrets.delete(name);
  else secrets.set(name, value);
}

export function clearSecrets() {
  secrets.clear();
}

export async function getSecret(name) {
  if (!secrets.has(name)) throw new Error(`Secret not found: ${name}`);
  return secrets.get(name);
}
