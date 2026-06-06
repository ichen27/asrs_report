import { describe, expect, test } from 'vitest';
import { visibleNavigation } from '../src/public/dashboard/navigation.js';

describe('dashboard navigation', () => {
  test('public members see only dashboard and profile', () => {
    expect(visibleNavigation().flatMap((group) => group.items.map((item) => item.id)))
      .toEqual(['dashboard', 'profile']);
  });

  test.each([null, {}, 42, 'initiatives.manage'])(
    'malformed permissions %j degrade to public navigation',
    (permissions) => {
      expect(visibleNavigation(permissions).flatMap((group) => (
        group.items.map((item) => item.id)
      ))).toEqual(['dashboard', 'profile']);
    },
  );

  test('staff modules follow permission keys', () => {
    const ids = visibleNavigation([
      'initiatives.manage',
      'reporting.view',
      'surveys.distribute',
      'goals.manage',
    ]).flatMap((group) => group.items.map((item) => item.id));
    expect(ids).toEqual([
      'dashboard',
      'initiatives',
      'reports',
      'surveys',
      'goals',
      'categories',
      'profile',
    ]);
  });

  test('admin permissions expose all operations modules', () => {
    const ids = visibleNavigation([
      'initiatives.manage',
      'reporting.view',
      'surveys.distribute',
      'goals.manage',
      'performance.view',
      'users.manage',
      'audit.view',
      'budgets.manage',
      'conflicts.manage',
      'import.manage',
    ]).flatMap((group) => group.items.map((item) => item.id));
    expect(ids).toEqual([
      'dashboard',
      'initiatives',
      'reports',
      'surveys',
      'goals',
      'progress',
      'categories',
      'users',
      'audit',
      'budgets',
      'conflicts',
      'import',
      'profile',
    ]);
  });

  test('does not mutate permissions or expose static navigation containers', () => {
    const permissions = Object.freeze(['initiatives.manage']);
    const navigation = visibleNavigation(permissions);
    const originalGroup = navigation[0];
    const originalItem = navigation[0].items[0];

    navigation[0].items[0].label = 'Changed';
    navigation[0].items.push({ id: 'extra', label: 'Extra' });

    const freshNavigation = visibleNavigation(permissions);

    expect(permissions).toEqual(['initiatives.manage']);
    expect(freshNavigation[0]).not.toBe(originalGroup);
    expect(freshNavigation[0].items[0]).not.toBe(originalItem);
    expect(freshNavigation[0].items[0].label).toBe('Dashboard');
    expect(freshNavigation.flatMap((group) => group.items.map((item) => item.id)))
      .not.toContain('extra');
  });
});
