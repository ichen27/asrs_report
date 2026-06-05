import { beforeEach, describe, expect, test } from 'vitest';
import { setWixDataMock } from './helpers/wix-data-module.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';
import { setCurrentMember } from './helpers/wix-members-backend-module.js';

let wixData;

function seedAccess(permissions = []) {
  wixData.reset({
    UserProfiles: [{
      _id: 'profile-1',
      legacyId: 1,
      memberId: 'member-1',
      email: 'member@example.org',
      role: 'test-role',
    }],
    RolePermissions: permissions.map((permissionKey, index) => ({
      _id: `role-permission-${index}`,
      role: 'test-role',
      permissionKey,
    })),
    InitiativeBudgets: [],
    BudgetHistory: [],
    Initiatives: [{ _id: 'initiative-1', legacyId: 1, initiativeName: 'Program' }],
    Reports: [
      {
        _id: 'report-1',
        legacyId: 1,
        initiativeLegacyId: 1,
        name: 'Published',
        status: 'published',
      },
      {
        _id: 'report-2',
        legacyId: 2,
        initiativeLegacyId: 1,
        name: 'Draft',
        status: 'draft',
      },
    ],
    Trends: [],
    SurveyDistributions: [{
      _id: 'distribution-1',
      legacyId: 1,
      title: 'Private distribution',
      startDate: '2026-06-05',
      endDate: '2026-06-06',
      status: 'active',
      recipientEmails: ['student@example.org'],
    }],
  });
  setCurrentMember({ _id: 'member-1', loginEmail: 'member@example.org' });
}

beforeEach(() => {
  wixData = createWixDataMock();
  setWixDataMock(wixData);
  setCurrentMember(null);
});

describe('backend permission matrix', () => {
  test('anonymous callers cannot read budget performance', async () => {
    const { getBudgetPerformance } = await import('../src/backend/budgets.jsw');
    await expect(getBudgetPerformance()).rejects.toThrow('Forbidden: performance.view');
  });

  test('public report API never exposes drafts through includeAll', async () => {
    seedAccess(['reporting.view']);
    const { listReportsByInitiative } = await import('../src/backend/reports.jsw');

    const result = await listReportsByInitiative(1, true);

    expect(result.reports.map((report) => report.name)).toEqual(['Published']);
  });

  test('reporting.view does not authorize trend writes', async () => {
    seedAccess(['reporting.view']);
    const { createTrend } = await import('../src/backend/trends.jsw');

    await expect(createTrend({ initiativeLegacyId: 1, trendKey: 'attendance' }))
      .rejects.toThrow('Forbidden: reports.create');
  });

  test('surveys.take does not expose distribution recipient emails', async () => {
    seedAccess(['surveys.take']);
    const { listDistributions } = await import('../src/backend/surveys.jsw');

    await expect(listDistributions()).rejects.toThrow('Forbidden: surveys.distribute');
  });
});
