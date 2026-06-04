import { describe, it, expect } from 'vitest';
import { hasPermission, isStaffOrAdmin } from '../src/backend/access.js';

const perms = ['reporting.view', 'reports.create', 'initiatives.manage'];

describe('access (permission-key authorization)', () => {
  it('hasPermission', () => {
    expect(hasPermission(perms, 'reports.create')).toBe(true);
    expect(hasPermission(perms, 'users.manage')).toBe(false);
    expect(hasPermission(null, 'reporting.view')).toBe(false);
  });
  it('isStaffOrAdmin', () => {
    expect(isStaffOrAdmin(['reporting.view', 'reports.create'])).toBe(true);
    expect(isStaffOrAdmin(['reporting.view', 'surveys.take'])).toBe(false);
    expect(isStaffOrAdmin([])).toBe(false);
  });
});
