import { beforeEach, describe, expect, test } from 'vitest';
import { setWixDataMock } from './helpers/wix-data-module.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';
import { setCurrentMember } from './helpers/wix-members-backend-module.js';

let wixData;

beforeEach(() => {
  wixData = createWixDataMock({
    UserProfiles: [{
      _id: 'profile-1',
      memberId: 'member-1',
      email: 'staff@example.org',
      role: 'staff',
    }],
    RolePermissions: [{
      _id: 'permission-1',
      role: 'staff',
      permissionKey: 'forms.create',
    }],
    Forms: [{ _id: 'form-1', legacyId: 10, formName: 'Survey' }],
    FormFields: [{ _id: 'ff-1', legacyId: 20, formLegacyId: 10, fieldLegacyId: 30 }],
    Fields: [{ _id: 'field-1', legacyId: 30, fieldKey: 'grade' }],
    FieldOptions: [{ _id: 'option-1', legacyId: 40, fieldLegacyId: 30, optionValue: '7th' }],
    Submissions: [{ _id: 'submission-1', legacyId: 50, formLegacyId: 10 }],
    SubmissionValues: [{
      _id: 'value-1',
      legacyId: 60,
      submissionLegacyId: 50,
      fieldLegacyId: 30,
      valueText: '7th',
    }],
    SurveyDistributions: [{ _id: 'distribution-1', legacyId: 70, surveyTemplateId: '10' }],
    LegacySurveys: [],
    Reports: [],
    AuditLog: [],
  });
  setWixDataMock(wixData);
  setCurrentMember({ _id: 'member-1', loginEmail: 'staff@example.org' });
});

describe('cascade deletion', () => {
  test('deleting a template removes dependent normalized records', async () => {
    const { deleteTemplateById } = await import('../src/backend/surveys.jsw');

    await deleteTemplateById(10);

    expect(wixData.items('Forms')).toHaveLength(0);
    expect(wixData.items('FormFields')).toHaveLength(0);
    expect(wixData.items('Submissions')).toHaveLength(0);
    expect(wixData.items('SubmissionValues')).toHaveLength(0);
    expect(wixData.items('SurveyDistributions')).toHaveLength(0);
    expect(wixData.items('Fields')).toHaveLength(0);
    expect(wixData.items('FieldOptions')).toHaveLength(0);
  });

  test('deleting an initiative removes its complete dependent record graph', async () => {
    wixData = createWixDataMock({
      UserProfiles: [{
        _id: 'profile-1',
        memberId: 'member-1',
        email: 'staff@example.org',
        role: 'staff',
      }],
      RolePermissions: [{
        _id: 'permission-1',
        role: 'staff',
        permissionKey: 'initiatives.manage',
      }],
      Initiatives: [{ _id: 'initiative-1', legacyId: 1, initiativeName: 'TM17' }],
      Forms: [{ _id: 'form-1', legacyId: 10, initiativeLegacyId: 1 }],
      FormFields: [{ _id: 'ff-1', legacyId: 20, formLegacyId: 10, fieldLegacyId: 30 }],
      Fields: [{
        _id: 'field-1',
        legacyId: 30,
        initiativeLegacyId: 1,
        scope: 'initiative_specific',
      }],
      FieldOptions: [{ _id: 'option-1', legacyId: 40, fieldLegacyId: 30 }],
      Submissions: [{
        _id: 'submission-1',
        legacyId: 50,
        formLegacyId: 10,
        initiativeLegacyId: 1,
      }],
      SubmissionValues: [{ _id: 'value-1', legacyId: 60, submissionLegacyId: 50 }],
      SurveyDistributions: [{ _id: 'distribution-1', legacyId: 70, surveyTemplateId: '10' }],
      Goals: [{ _id: 'goal-1', legacyId: 80, initiativeLegacyId: 1 }],
      GoalProgressHistory: [{
        _id: 'goal-history-1',
        legacyId: 81,
        goalLegacyId: 80,
        initiativeLegacyId: 1,
      }],
      GoalEditConflicts: [{
        _id: 'conflict-1',
        legacyId: 82,
        goalLegacyId: 80,
        initiativeLegacyId: 1,
      }],
      InitiativeBudgets: [{ _id: 'budget-1', legacyId: 90, initiativeLegacyId: 1 }],
      BudgetHistory: [{
        _id: 'budget-history-1',
        legacyId: 91,
        budgetLegacyId: 90,
        initiativeLegacyId: 1,
      }],
      Trends: [{ _id: 'trend-1', legacyId: 100, initiativeLegacyId: 1 }],
      Reports: [{ _id: 'report-1', legacyId: 110, initiativeLegacyId: 1 }],
      ReportGenerationLogs: [{
        _id: 'report-log-1',
        legacyId: 111,
        initiativeLegacyId: 1,
      }],
      InitiativeMembers: [{ _id: 'member-link-1', legacyId: 120, initiativeLegacyId: 1 }],
      InitiativeCategories: [{ _id: 'category-link-1', legacyId: 130, initiativeLegacyId: 1 }],
      AuditLog: [],
    });
    setWixDataMock(wixData);

    const { deleteInitiative } = await import('../src/backend/initiativesAdmin.jsw');
    await deleteInitiative(1);

    for (const collection of [
      'Initiatives',
      'Forms',
      'FormFields',
      'Fields',
      'FieldOptions',
      'Submissions',
      'SubmissionValues',
      'SurveyDistributions',
      'Goals',
      'GoalProgressHistory',
      'GoalEditConflicts',
      'InitiativeBudgets',
      'BudgetHistory',
      'Trends',
      'Reports',
      'ReportGenerationLogs',
      'InitiativeMembers',
      'InitiativeCategories',
    ]) {
      expect(wixData.items(collection), collection).toHaveLength(0);
    }
    expect(wixData.items('AuditLog')).toHaveLength(1);
  });
});
