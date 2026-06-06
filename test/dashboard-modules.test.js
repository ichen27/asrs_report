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
