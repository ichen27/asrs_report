import { beforeEach, describe, expect, test } from 'vitest';
import { setWixDataMock } from './helpers/wix-data-module.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';
import { setCurrentMember } from './helpers/wix-members-backend-module.js';

let wixData;

beforeEach(() => {
  wixData = createWixDataMock({
    UserProfiles: [{
      _id: 'profile-1',
      legacyId: 1,
      memberId: 'member-1',
      email: 'staff@example.org',
      role: 'staff',
    }],
    RolePermissions: [{
      _id: 'permission-1',
      role: 'staff',
      permissionKey: 'reports.create',
    }],
    Initiatives: [{
      _id: 'initiative-1',
      legacyId: 1,
      initiativeName: 'Student Success',
    }],
    Forms: [{
      _id: 'form-1',
      legacyId: 10,
      initiativeLegacyId: 1,
      formName: 'Outcome Survey',
    }],
    FormFields: [
      { _id: 'ff-1', legacyId: 1, formLegacyId: 10, fieldLegacyId: 100, displayOrder: 0 },
      { _id: 'ff-2', legacyId: 2, formLegacyId: 10, fieldLegacyId: 101, displayOrder: 1 },
    ],
    Fields: [
      { _id: 'field-1', legacyId: 100, fieldKey: 'grade', fieldLabel: 'Grade', fieldType: 'text' },
      { _id: 'field-2', legacyId: 101, fieldKey: 'score', fieldLabel: 'Score', fieldType: 'number' },
    ],
    Submissions: [
      { _id: 'sub-1', legacyId: 1000, initiativeLegacyId: 1, formLegacyId: 10 },
      { _id: 'sub-2', legacyId: 1001, initiativeLegacyId: 1, formLegacyId: 10 },
      { _id: 'sub-3', legacyId: 1002, initiativeLegacyId: 1, formLegacyId: 10 },
    ],
    SubmissionValues: [
      { _id: 'sv-1', legacyId: 1, submissionLegacyId: 1000, fieldLegacyId: 100, valueText: '7th' },
      { _id: 'sv-2', legacyId: 2, submissionLegacyId: 1000, fieldLegacyId: 101, valueNumber: 10 },
      { _id: 'sv-3', legacyId: 3, submissionLegacyId: 1001, fieldLegacyId: 100, valueText: '7th' },
      { _id: 'sv-4', legacyId: 4, submissionLegacyId: 1001, fieldLegacyId: 101, valueNumber: 20 },
      { _id: 'sv-5', legacyId: 5, submissionLegacyId: 1002, fieldLegacyId: 100, valueText: '8th' },
      { _id: 'sv-6', legacyId: 6, submissionLegacyId: 1002, fieldLegacyId: 101, valueNumber: 30 },
    ],
    Reports: [],
    ReportGenerationLogs: [],
    AuditLog: [],
  });
  setWixDataMock(wixData);
  setCurrentMember({ _id: 'member-1', loginEmail: 'staff@example.org' });
});

describe('report generation', () => {
  test('stores filtered rows, metrics, explainability, and trend data', async () => {
    const { createReport } = await import('../src/backend/reportsAdmin.jsw');

    await createReport({
      initiativeId: 1,
      name: 'Grade report',
      filters: { Grade: '7th' },
      sorts: [{ attribute: 'Score', direction: 'desc' }],
      trendConfig: {
        variables: ['Score'],
        enabledCalc: true,
        enabledDisplay: true,
        method: 'delta_halves',
        thresholdPct: 2,
      },
    });

    const snapshot = wixData.items('Reports')[0].reportData;
    expect(snapshot.results.metrics).toMatchObject({
      totalRows: 2,
      totalRowsUnfiltered: 3,
      filterMatchRate: 66.7,
    });
    expect(snapshot.results.filteredTableData.map((row) => row.score)).toEqual([20, 10]);
    expect(snapshot.results.explainability).toMatchObject({
      inputRowCount: 3,
      outputRowCount: 2,
    });
    expect(snapshot.results.trendData).toHaveLength(1);
  });
});
