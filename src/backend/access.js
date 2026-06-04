import { PUBLIC_PERMISSIONS } from 'public/constants';
export function hasPermission(permissions, key) {
  return Array.isArray(permissions) && permissions.includes(key);
}
export function isStaffOrAdmin(permissions) {
  if (!Array.isArray(permissions)) return false;
  return permissions.some((p) => !PUBLIC_PERMISSIONS.includes(p));
}