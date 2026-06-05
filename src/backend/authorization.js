export function assertPermission(access, key) {
  if (!access?.permissions?.includes(key)) {
    throw new Error(`Forbidden: ${key}`);
  }
  return access;
}

export function assertAnyPermission(access, keys) {
  if (!keys.some((key) => access?.permissions?.includes(key))) {
    throw new Error(`Forbidden: ${keys.join('|')}`);
  }
  return access;
}
