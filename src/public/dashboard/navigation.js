const NAVIGATION = [
  {
    label: 'Main',
    items: [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'initiatives', label: 'Initiatives', permission: 'initiatives.manage' },
      { id: 'reports', label: 'Reports', permission: 'reporting.view' },
      { id: 'surveys', label: 'Surveys', permission: 'surveys.distribute' },
    ],
  },
  {
    label: 'Analytics',
    items: [
      { id: 'goals', label: 'Goals & Scoring', permission: 'goals.manage' },
      { id: 'progress', label: 'Progress', permission: 'performance.view' },
      { id: 'categories', label: 'Categories', permission: 'initiatives.manage' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { id: 'users', label: 'User Management', permission: 'users.manage' },
      { id: 'audit', label: 'Audit Logs', permission: 'audit.view' },
      { id: 'budgets', label: 'Budgets', permission: 'budgets.manage' },
      { id: 'conflicts', label: 'Conflicts', permission: 'conflicts.manage' },
      { id: 'import', label: 'Import', permission: 'import.manage' },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'profile', label: 'My Profile' },
    ],
  },
];

export function visibleNavigation(permissions = []) {
  const permissionSet = new Set(Array.isArray(permissions) ? permissions : []);

  return NAVIGATION
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => !item.permission || permissionSet.has(item.permission))
        .map((item) => ({ ...item })),
    }))
    .filter((group) => group.items.length > 0);
}
