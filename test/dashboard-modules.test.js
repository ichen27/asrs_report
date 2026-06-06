import { describe, expect, test, vi } from 'vitest';
import {
  dashboardViewModel,
  loadDashboardData,
  renderDashboard,
} from '../src/public/dashboard/modules/dashboard.js';
import {
  categoryNameForInitiative,
  deleteInitiativePayload,
  hydrateInitiativeForm,
  initiativeViewModel,
  renderInitiatives,
  validateInitiativeForm,
} from '../src/public/dashboard/modules/initiatives.js';
import {
  categoryReassignmentPayload,
  renderCategories,
  sanitizeCategoryError,
  validateCategoryForm,
} from '../src/public/dashboard/modules/categories.js';
import {
  comparisonSelection,
  deleteReportPayload,
  normalizeReportSnapshot,
  renderReports,
  reorderReportsPayload,
  reportStatusPayload,
  reportViewModel,
  validateReportConfiguration,
  validateTrendConfiguration,
  wizardState,
} from '../src/public/dashboard/modules/reports.js';
import {
  createQuestion,
  distributionPayload,
  qrCreatePayload,
  qrDeletePayload,
  qrDownloadPayload,
  qrStatusPayload,
  renderSurveys,
  surveyTabState,
  templatePayload,
  updateQuestionOptions,
  validateDistribution,
  validateTemplate,
} from '../src/public/dashboard/modules/surveys.js';
import {
  goalPayload,
  goalScoreLabel,
  progressSeries,
  renderGoals,
  validateGoalForm,
} from '../src/public/dashboard/modules/goals.js';
import {
  budgetPayload,
  budgetTotals,
  fiscalYearFilter,
  renderBudgets,
  validateBudgetForm,
} from '../src/public/dashboard/modules/budgets.js';
import {
  conflictResolutionPayload,
  conflictStatusLabel,
  renderConflicts,
  sanitizeConflictPatch,
} from '../src/public/dashboard/modules/conflicts.js';
import {
  disableSelfDelete,
  renderUsers,
  rolePayload,
  userFilters,
  userPayload,
} from '../src/public/dashboard/modules/users.js';
import {
  auditQueryPayload,
  renderAudit,
} from '../src/public/dashboard/modules/audit.js';
import {
  importFileType,
  importPreviewState,
  importPreviewPayload,
  renderImport,
} from '../src/public/dashboard/modules/import.js';
import {
  profileActionIntent,
  profilePayload,
  renderProfile,
  validateProfileForm,
} from '../src/public/dashboard/modules/profile.js';

describe('dashboard overview module', () => {
  test('computes dashboard metrics and recent initiatives', () => {
    const model = dashboardViewModel({
      initiatives: [
        { id: 1, name: 'Active', status: 'Active', participant_count: 4 },
        { id: 2, name: 'Draft', status: 'Draft', participant_count: 0 },
      ],
      reports: [{ id: 1, status: 'published' }],
      surveys: [{ id: 1 }, { id: 2 }],
      notifications: [{ id: 'report-1' }],
    });

    expect(model.metrics).toEqual({
      activeInitiatives: 1,
      surveysCollected: 2,
      reportsPublished: 1,
      totalInitiatives: 2,
    });
    expect(model.recentInitiatives[0].name).toBe('Active');
  });

  test('normalizes common backend collection shapes', () => {
    const model = dashboardViewModel({
      initiatives: { initiatives: [{ initiativeName: 'Named', status: 'active' }] },
      reports: { items: [{ reportName: 'Published', status: 'Published' }] },
      surveys: { surveys: [{ id: 1 }] },
      notifications: { notifications: [{ message: 'Ready' }] },
    });

    expect(model.metrics.activeInitiatives).toBe(1);
    expect(model.metrics.reportsPublished).toBe(1);
    expect(model.metrics.surveysCollected).toBe(1);
    expect(model.notifications[0].message).toBe('Ready');
  });

  test('falls back to public reports when staff reads are forbidden', async () => {
    const request = vi.fn(async (action) => {
      if (action === 'reports.list') {
        throw { code: 'FORBIDDEN' };
      }
      if (action === 'reports.public') {
        return [{ status: 'published' }];
      }
      if (action === 'initiatives.list' || action === 'surveys.list' || action === 'notifications.list') {
        throw { code: 'FORBIDDEN' };
      }
      throw new Error(action);
    });

    const data = await loadDashboardData({ request });
    const model = dashboardViewModel(data);

    expect(request).toHaveBeenCalledWith('reports.public');
    expect(model.metrics).toEqual({
      activeInitiatives: 0,
      surveysCollected: 0,
      reportsPublished: 1,
      totalInitiatives: 0,
    });
  });

  test('renders escaped dashboard cards, actions, table, and notifications', async () => {
    const html = await renderDashboard({
      request: async (action) => {
        if (action === 'initiatives.list') {
          return [{ id: 1, name: '<Active>', status: 'Active', participant_count: 3 }];
        }
        if (action === 'reports.list') {
          return [{ id: 2, title: 'Report', status: 'published' }];
        }
        if (action === 'surveys.list') {
          return [{ id: 3 }];
        }
        if (action === 'notifications.list') {
          return [{ id: 'n1', message: '<Ready>', type: 'success' }];
        }
        return [];
      },
      access: {
        email: 'member@example.org',
        permissions: ['initiatives.manage', 'reporting.view'],
      },
    });

    expect(html).toContain('Good ');
    expect(html).toContain('data-module="initiatives"');
    expect(html).toContain('data-module="reports"');
    expect(html).not.toContain('data-module="users"');
    expect(html).toContain('&lt;Active&gt;');
    expect(html).toContain('&lt;Ready&gt;');
    expect(html).not.toContain('<Active>');
    expect(html).toContain('class="status-pill status-success"');
  });
});

describe('initiative dashboard module', () => {
  const initiatives = [
    { id: 1, name: 'Active Tutoring', status: 'Active', categoryLegacyId: 10 },
    { id: 2, name: 'Draft Robotics', status: 'Draft', categoryLegacyId: 20 },
    { id: 3, name: 'Archived Debate', status: 'Archived', categoryLegacyId: 10 },
  ];
  const categories = [
    { legacyId: 10, categoryName: 'Education' },
    { legacyId: 20, categoryName: 'STEM' },
  ];

  test('computes initiative status counts and filters by search/status', () => {
    const model = initiativeViewModel({
      initiatives,
      categories,
      filters: { query: 'robot', status: 'draft' },
    });

    expect(model.metrics).toEqual({
      active: 1,
      draft: 1,
      archived: 1,
      total: 3,
    });
    expect(model.filtered.map((item) => item.name)).toEqual(['Draft Robotics']);
  });

  test('displays category names for initiatives', () => {
    expect(categoryNameForInitiative(initiatives[0], categories)).toBe('Education');
    expect(categoryNameForInitiative({ categoryLegacyId: 99 }, categories)).toBe('Uncategorized');
  });

  test('hydrates edit forms and validates required initiative name', () => {
    expect(hydrateInitiativeForm({
      id: 7,
      initiativeName: 'Mentoring',
      description: 'After school',
      status: 'Active',
      settings: { public: true },
      attributes: [{ key: 'grade' }],
      questions: [{ label: 'Question' }],
    })).toMatchObject({
      id: 7,
      name: 'Mentoring',
      description: 'After school',
      status: 'Active',
      public: true,
    });
    expect(validateInitiativeForm({ name: '   ' })).toEqual({
      name: 'Initiative name is required.',
    });
  });

  test('builds delete confirmation payloads', () => {
    expect(deleteInitiativePayload({ id: 9 })).toEqual({ id: 9 });
    expect(() => deleteInitiativePayload({})).toThrow('Initiative id is required.');
  });

  test('renders initiative table, edit form, and management tabs safely', async () => {
    const html = await renderInitiatives({
      request: async (action) => {
        if (action === 'initiatives.list') return { initiatives };
        if (action === 'categories.list') return { categories };
        return [];
      },
    });

    expect(html).toContain('Active Tutoring');
    expect(html).toContain('Education');
    expect(html).toContain('data-action="initiative-edit"');
    expect(html).toContain('data-action="initiative-delete-confirm"');
    expect(html).toContain('Members');
    expect(html).toContain('Participants');
    expect(html).toContain('Submissions');
  });
});

describe('category dashboard module', () => {
  test('validates category names and reassignment targets', () => {
    expect(validateCategoryForm({ category_name: '   ' })).toEqual({
      category_name: 'Category name is required.',
    });
    expect(categoryReassignmentPayload({ sourceId: 1, targetId: 2 })).toEqual({
      id: 1,
      targetId: 2,
    });
    expect(() => categoryReassignmentPayload({ sourceId: 1, targetId: 1 }))
      .toThrow('Choose a different category to receive linked initiatives.');
  });

  test('sanitizes linked-category backend errors', () => {
    const error = new Error('Category has linked initiatives in InitiativeCategories');
    error.linked = [{ initiative_name: 'Robotics' }];

    expect(sanitizeCategoryError(error)).toBe(
      'Category has linked initiatives. Reassign Robotics before deleting.',
    );
  });

  test('renders category workflows and reassignment options safely', async () => {
    const html = await renderCategories({
      request: async (action) => {
        if (action === 'categories.list') {
          return {
            categories: [
              { legacyId: 1, categoryName: '<Education>', description: 'Programs' },
              { legacyId: 2, categoryName: 'STEM', description: '' },
            ],
          };
        }
        return {};
      },
    });

    expect(html).toContain('&lt;Education&gt;');
    expect(html).toContain('data-action="category-create"');
    expect(html).toContain('data-action="category-update"');
    expect(html).toContain('data-action="category-delete-confirm"');
    expect(html).toContain('data-action="category-reassign"');
    expect(html).not.toContain('<Education>');
  });
});

describe('report dashboard module', () => {
  const reports = [
    {
      id: 1,
      name: 'Published Impact',
      status: 'published',
      initiativeId: 10,
      initiativeName: 'Tutoring',
      createdAt: '2026-06-01T12:00:00Z',
    },
    {
      id: 2,
      name: 'Draft STEM',
      status: 'draft',
      initiativeId: 20,
      initiativeName: 'Robotics',
      createdAt: '2026-06-05T12:00:00Z',
    },
    {
      id: 3,
      name: 'Completed Older',
      status: 'completed',
      initiativeId: 10,
      initiativeName: 'Tutoring',
      createdAt: '2026-05-01T12:00:00Z',
    },
  ];

  test('filters published and management reports by query, status, initiative, and date', () => {
    const published = reportViewModel({
      reports,
      mode: 'published',
      filters: { query: 'impact', initiativeId: 10 },
    });
    const management = reportViewModel({
      reports,
      mode: 'management',
      filters: { status: 'draft', startDate: '2026-06-01', endDate: '2026-06-30' },
    });

    expect(published.filtered.map((report) => report.name)).toEqual(['Published Impact']);
    expect(management.filtered.map((report) => report.name)).toEqual(['Draft STEM']);
    expect(published.metrics).toEqual({ published: 1, drafts: 1, completed: 1, total: 3 });
  });

  test('report wizard requires initiative and report name', () => {
    expect(validateReportConfiguration({ initiativeId: '', name: '' })).toEqual({
      initiativeId: 'Select an initiative.',
      name: 'Report name is required.',
    });
  });

  test('validates trend configuration and wizard step state', () => {
    expect(validateTrendConfiguration({
      enabledCalc: true,
      variables: [],
    })).toEqual({ variables: 'Choose at least one variable for trend calculation.' });
    expect(wizardState({ step: 2 })).toEqual({
      current: 2,
      labels: ['Configuration', 'Trends', 'Preview & Generate'],
    });
  });

  test('builds report status, reorder, delete, and comparison payloads', () => {
    expect(reportStatusPayload({ id: 3, status: 'published' })).toEqual({
      id: 3,
      body: { status: 'published' },
    });
    expect(reorderReportsPayload([{ id: 2 }, { id: 1 }])).toEqual({
      order: [
        { id: 2, display_order: 1 },
        { id: 1, display_order: 2 },
      ],
    });
    expect(deleteReportPayload({ id: 7, reason: 'Duplicate' })).toEqual({
      id: 7,
      reason: 'Duplicate',
    });
    expect(comparisonSelection([1, 2, 3, 4], 3)).toEqual([1, 2, 3]);
  });

  test('normalizes report snapshots for viewer sections', () => {
    const snapshot = normalizeReportSnapshot({
      results: {
        summary: { totalParticipants: 9 },
        metrics: { totalRows: 4 },
        chartData: { rows: [{ label: 'A', value: 2 }] },
        filteredTableData: [{ grade: 'A' }],
        trendData: [{ variable: 'Score', points: [] }],
        explainability: { outputRowCount: 1 },
      },
    });

    expect(snapshot.summary.totalParticipants).toBe(9);
    expect(snapshot.metrics.totalRows).toBe(4);
    expect(snapshot.tableRows).toEqual([{ grade: 'A' }]);
    expect(snapshot.trends[0].variable).toBe('Score');
  });

  test('renders report viewer, management table, wizard, comparison, and AI actions safely', async () => {
    const html = await renderReports({
      request: async (action) => {
        if (action === 'reports.list') return { reports };
        if (action === 'reports.public') return [reports[0]];
        if (action === 'initiatives.list') return { initiatives: [{ id: 10, name: '<Tutoring>' }] };
        if (action === 'reports.ai.get') return { cached: false, insights: null };
        return {};
      },
    });

    expect(html).toContain('Published Reports');
    expect(html).toContain('Management');
    expect(html).toContain('Configuration');
    expect(html).toContain('Trends');
    expect(html).toContain('Preview &amp; Generate');
    expect(html).toContain('data-action="report-delete-confirm"');
    expect(html).toContain('data-action="report-ai-generate"');
    expect(html).toContain('data-action="reports-reorder"');
    expect(html).toContain('&lt;Tutoring&gt;');
    expect(html).not.toContain('<Tutoring>');
  });
});

describe('survey dashboard module', () => {
  test('tracks template, submissions, distribution, and QR tabs', () => {
    expect(surveyTabState({ active: 'qr' })).toEqual({
      active: 'qr',
      tabs: ['templates', 'submissions', 'distributions', 'qr'],
    });
    expect(surveyTabState({ active: 'unknown' }).active).toBe('templates');
  });

  test('creates supported question types and edits options', () => {
    expect(createQuestion('email')).toMatchObject({
      type: 'email',
      required: false,
      question: 'New email question',
    });
    expect(createQuestion('select').options).toEqual(['Option 1']);
    expect(updateQuestionOptions(
      { type: 'select', options: ['A'] },
      { action: 'add', value: 'B' },
    ).options).toEqual(['A', 'B']);
    expect(updateQuestionOptions(
      { type: 'select', options: ['A', 'B'] },
      { action: 'remove', index: 0 },
    ).options).toEqual(['B']);
  });

  test('validates required built-in questions and serializes template payloads', () => {
    const template = {
      title: 'Spring Survey',
      initiativeId: 4,
      questions: [
        { question: 'Name', type: 'text', builtIn: 'name', required: true },
        { question: 'Email', type: 'email', builtIn: 'email', required: true },
        { question: 'Score', type: 'number', required: false },
      ],
    };

    expect(validateTemplate({ title: '', questions: [] })).toMatchObject({
      title: 'Template title is required.',
      questions: 'Add at least one question.',
      builtIns: 'Name and email questions are required.',
    });
    expect(templatePayload(template)).toMatchObject({
      title: 'Spring Survey',
      initiative_id: 4,
      questions: [
        { text: { question: 'Name', type: 'text', required: true } },
        { text: { question: 'Email', type: 'email', required: true } },
        { text: { question: 'Score', type: 'number', required: false } },
      ],
    });
  });

  test('distribution rejects an end date before the start date and invalid emails', () => {
    expect(validateDistribution({
      templateId: 1,
      title: 'Spring',
      startDate: '2026-06-10',
      endDate: '2026-06-01',
      recipientEmails: ['student@example.org', 'bad email'],
    })).toMatchObject({
      endDate: 'End date must be on or after the start date.',
      recipientEmails: 'Enter valid recipient email addresses.',
    });
    expect(distributionPayload({
      templateId: 1,
      title: 'Spring',
      startDate: '2026-06-01',
      endDate: '2026-06-10',
      recipientEmails: ['student@example.org'],
      createdByUserId: 9,
    })).toEqual({
      survey_template_id: 1,
      title: 'Spring',
      start_date: '2026-06-01',
      end_date: '2026-06-10',
      recipient_emails: ['student@example.org'],
      created_by_user_id: 9,
    });
  });

  test('builds QR create, download, status, and delete payloads', () => {
    expect(qrCreatePayload({
      qrType: 'survey_template',
      targetId: 11,
      description: 'Lobby',
      expiresAt: '2026-12-31',
      baseUrl: 'https://example.org',
    })).toEqual({
      qrType: 'survey_template',
      targetId: 11,
      description: 'Lobby',
      expiresAt: '2026-12-31',
      baseUrl: 'https://example.org',
    });
    expect(qrDownloadPayload({ qrCodeKey: 'abc', format: 'svg', size: 300 })).toEqual({
      qrCodeKey: 'abc',
      format: 'svg',
      size: 300,
    });
    expect(qrStatusPayload({ id: 5, isActive: false })).toEqual({
      id: 5,
      patch: { isActive: false },
    });
    expect(qrDeletePayload({ id: 5 })).toEqual({ id: 5 });
  });

  test('renders survey builder, distribution, submissions, and QR workflows safely', async () => {
    const html = await renderSurveys({
      request: async (action) => {
        if (action === 'templates.list') return [{ id: 1, title: '<Spring>', questions: [] }];
        if (action === 'surveys.list') return { surveys: [{ id: 2, name: 'Submission', email: 'a@example.org' }] };
        if (action === 'distributions.list') return { distributions: [{ distribution_id: 3, title: 'Open', status: 'active' }] };
        if (action === 'qr.list') return { qrCodes: [{ qrCodeId: 4, qrCodeKey: 'abc', qrType: 'survey_template', stats: { totalScans: 2 } }] };
        return {};
      },
    });

    expect(html).toContain('Form Builder');
    expect(html).toContain('Required information');
    expect(html).toContain('Question type palette');
    expect(html).toContain('data-action="template-save"');
    expect(html).toContain('data-action="distribution-create"');
    expect(html).toContain('data-action="qr-create"');
    expect(html).toContain('data-action="qr-download"');
    expect(html).toContain('data-action="qr-delete"');
    expect(html).toContain('&lt;Spring&gt;');
    expect(html).not.toContain('<Spring>');
  });
});

describe('performance dashboard modules', () => {
  test('validates goals, formats score display, and preserves optimistic timestamps', () => {
    expect(validateGoalForm({
      initiative_id: '',
      goal_name: '',
      target_metric: '',
      target_value: '',
      weight: 0,
      scoring_method: 'linear',
    })).toMatchObject({
      initiative_id: 'Select an initiative.',
      goal_name: 'Goal name is required.',
      target_metric: 'Target metric is required.',
      target_value: 'Target value is required.',
      weight: 'Weight must be greater than 1 and less than 100.',
    });
    expect(goalScoreLabel({ score: 87.4 })).toBe('87.4%');
    expect(goalPayload({
      goal_id: 5,
      initiative_id: 1,
      goal_name: 'Attendance',
      target_metric: 'attendance',
      target_value: 90,
      current_value: 75,
      weight: 20,
      scoring_method: 'linear',
      updatedAt: '2026-06-01T00:00:00Z',
    })).toMatchObject({
      goal_id: 5,
      expected_updated_at: '2026-06-01T00:00:00Z',
      current_value: 75,
    });
  });

  test('shapes progress-history series by goal', () => {
    expect(progressSeries({
      history: [
        { goal_id: 1, goal_name: 'A', score: 50, created_at: '2026-06-01' },
        { goal_id: 1, goal_name: 'A', score: 75, created_at: '2026-06-02' },
      ],
    })).toEqual([{
      goalId: 1,
      goalName: 'A',
      points: [
        { date: '2026-06-01', score: 50 },
        { date: '2026-06-02', score: 75 },
      ],
    }]);
  });

  test('computes budget totals, validates forms, and filters fiscal years', () => {
    const budgets = [
      { total: 1000, total_spent: 250, fiscal_year: 2026 },
      { personnel: 200, equipment: 100, operations: 50, travel: 50, personnel_spent: 25, fiscal_year: 2025 },
    ];
    expect(budgetTotals(budgets)).toEqual({ allocated: 1400, spent: 275, remaining: 1125 });
    expect(fiscalYearFilter({ fiscalYear: '2026', department: 'STEM' })).toEqual({
      fiscalYear: 2026,
      department: 'STEM',
    });
    expect(validateBudgetForm({ initiativeId: '', fiscalYear: '', personnel: -1 })).toMatchObject({
      initiativeId: 'Select an initiative.',
      fiscalYear: 'Fiscal year is required.',
      personnel: 'Amounts must be non-negative numbers.',
    });
    expect(budgetPayload({
      budgetId: 3,
      initiativeId: 1,
      fiscalYear: 2026,
      department: 'STEM',
      personnel: 1,
      equipment: 2,
      operations: 3,
      travel: 4,
    })).toMatchObject({ budgetId: 3, initiativeId: 1, fiscalYear: 2026 });
  });

  test('builds conflict resolution payloads and sanitizes patches', () => {
    expect(conflictResolutionPayload({ id: 9, action: 'apply' })).toEqual({
      conflictLegacyId: 9,
      action: 'apply',
    });
    expect(() => conflictResolutionPayload({ id: 9, action: 'maybe' }))
      .toThrow('Choose Apply or Reject.');
    expect(conflictStatusLabel({ status: 'pending' })).toBe('Pending review');
    expect(sanitizeConflictPatch({ goalName: 'New', _id: 'hidden' })).toEqual({ goalName: 'New' });
  });

  test('renders goals, budgets, and conflicts safely', async () => {
    const api = {
      request: async (action) => {
        if (action === 'goals.initiatives') return { initiatives: [{ initiative_id: 1, initiative_name: '<Tutoring>' }] };
        if (action === 'goals.list') return { goals: [{ legacyId: 2, goalName: 'Attendance', score: 80, weight: 20 }], overallScore: 80 };
        if (action === 'goals.history') return { history: [{ goal_id: 2, goal_name: 'Attendance', score: 80, created_at: '2026-06-01' }] };
        if (action === 'budgets.performance') return { fiscalYears: [2026], departments: ['STEM'], initiatives: [{ initiative_id: 1, initiative_name: '<Tutoring>', total: 100, total_spent: 25, budgets: [] }] };
        if (action === 'budgets.list') return { budgets: [{ budget_id: 3, initiative_name: 'Tutoring', fiscal_year: 2026, total: 100, total_spent: 25 }] };
        if (action === 'conflicts.list') return { conflicts: [{ legacyId: 4, status: 'pending', proposedPatch: { goalName: '<New>' }, serverSnapshot: { goalName: 'Old' } }] };
        return {};
      },
    };

    const html = `${await renderGoals(api)}${await renderBudgets(api)}${await renderConflicts(api)}`;
    expect(html).toContain('Weighted score');
    expect(html).toContain('Budget performance');
    expect(html).toContain('Apply proposal');
    expect(html).toContain('&lt;Tutoring&gt;');
    expect(html).toContain('&lt;New&gt;');
    expect(html).not.toContain('<Tutoring>');
    expect(html).not.toContain('<New>');
  });
});

describe('administration dashboard modules', () => {
  test('filters users, disables self-delete, and builds user/role payloads', () => {
    const users = [
      { legacyId: 1, first_name: 'Ada', last_name: 'Admin', email: 'ada@example.org', user_type: 'admin' },
      { legacyId: 2, first_name: 'Sam', last_name: 'Staff', email: 'sam@example.org', user_type: 'staff' },
    ];

    expect(userFilters(users, { query: 'sam', role: 'staff' }).map((user) => user.email))
      .toEqual(['sam@example.org']);
    expect(disableSelfDelete(users[0], { email: 'ada@example.org' })).toBe(true);
    expect(userPayload({
      first_name: 'Sam',
      last_name: 'Staff',
      email: 'SAM@EXAMPLE.ORG',
      user_type: 'staff',
      phone_number: '(555) 123-4567',
    })).toEqual({
      first_name: 'Sam',
      last_name: 'Staff',
      email: 'sam@example.org',
      user_type: 'staff',
      phone_number: '5551234567',
    });
    expect(rolePayload({ role: 'staff', name: 'staff', permissions: ['users.manage'] })).toEqual({
      role: 'staff',
      name: 'staff',
      permissions: ['users.manage'],
    });
  });

  test('serializes audit queries and import preview state', () => {
    expect(auditQueryPayload({
      query: 'delete',
      dateFrom: '2026-06-01',
      dateTo: '2026-06-06',
      page: 2,
      limit: 25,
    })).toEqual({
      q: 'delete',
      dateFrom: '2026-06-01',
      dateTo: '2026-06-06',
      limit: 25,
      offset: 25,
    });
    expect(importFileType('users.csv')).toBe('csv');
    expect(importFileType('records.json')).toBe('json');
    expect(importPreviewState({ previewRows: [{ id: 1 }], totalRows: 10, previewToken: 'abc' }))
      .toMatchObject({ ready: true, totalRows: 10 });
    expect(importPreviewPayload({
      table: 'initiative',
      fileName: 'initiative.csv',
      fileContent: 'name\nTutoring',
      conflictMode: 'upsert',
    })).toMatchObject({
      table: 'initiative',
      fileType: 'csv',
      conflictMode: 'upsert',
    });
  });

  test('validates profile forms and emits Wix account action intents', () => {
    expect(validateProfileForm({ first_name: '', last_name: '', email: 'bad', phone_number: '12' }))
      .toMatchObject({
        first_name: 'First name is required.',
        last_name: 'Last name is required.',
        email: 'Enter a valid email address.',
        phone_number: 'Phone number must be 10 digits.',
      });
    expect(profilePayload({
      first_name: 'Ada',
      last_name: 'Lovelace',
      email: 'ADA@EXAMPLE.ORG',
      phone_number: '(555) 123-4567',
    })).toEqual({
      first_name: 'Ada',
      last_name: 'Lovelace',
      email: 'ada@example.org',
      phone_number: '5551234567',
    });
    expect(profileActionIntent('account')).toEqual({ action: 'account.open' });
    expect(profileActionIntent('logout')).toEqual({ action: 'auth.logout' });
  });

  test('renders users, roles, audit, import, and profile screens safely', async () => {
    const api = {
      request: async (action) => {
        if (action === 'users.list') return { users: [{ legacyId: 1, first_name: '<Ada>', last_name: 'Admin', email: 'ada@example.org', user_type: 'admin' }] };
        if (action === 'roles.list') return { roles: [{ type: 'admin', permissions: ['users.manage'], user_count: 1 }], allPermissions: [{ key: 'users.manage', label: 'Users' }] };
        if (action === 'audit.search') return { total: 1, rows: [{ legacyId: 1, event: 'user.deleted', userEmail: '<admin@example.org>', targetType: 'user', targetId: '2', reasonText: 'cleanup', createdAt: '2026-06-01', payload: { ok: true } }] };
        if (action === 'import.schemas') return { tables: [{ name: 'initiative', label: '<Initiative>', columns: [{ name: 'name', required: true }] }] };
        if (action === 'profile.get') return { user: { first_name: '<Ada>', last_name: 'Admin', email: 'ada@example.org', user_type: 'admin' }, submissions: [{ legacyId: 5, initiative_name: 'Tutoring', submitted_at: '2026-06-01' }] };
        return {};
      },
      access: { email: 'ada@example.org' },
    };

    const html = `${await renderUsers(api)}${await renderAudit(api)}${await renderImport(api)}${await renderProfile(api)}`;
    expect(html).toContain('Wix Members controls invitations and credentials');
    expect(html).toContain('data-action="user-delete"');
    expect(html).toContain('data-action="role-save"');
    expect(html).toContain('data-action="audit-search"');
    expect(html).toContain('data-action="import-preview"');
    expect(html).toContain('data-action="profile-save"');
    expect(html).toContain('data-action="account-open"');
    expect(html).toContain('data-action="auth-logout"');
    expect(html).toContain('&lt;Ada&gt;');
    expect(html).toContain('&lt;Initiative&gt;');
    expect(html).not.toContain('<Ada>');
  });
});
