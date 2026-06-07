import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const embedPath = join(rootDir, 'src/public/dashboard-embed.html');

const fixtures = {
  access: {
    role: 'admin',
    email: 'ada.admin@example.org',
    first_name: 'Ada',
    last_name: 'Admin',
    isStaffOrAdmin: true,
    permissions: [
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
    ],
  },
  initiatives: [
    {
      id: 1,
      legacyId: 1,
      initiative_id: 1,
      name: 'After-school Tutoring',
      initiativeName: 'After-school Tutoring',
      initiative_name: 'After-school Tutoring',
      status: 'Active',
      categoryLegacyId: 10,
      participant_count: 42,
      createdAt: '2026-06-01T12:00:00Z',
    },
    {
      id: 2,
      legacyId: 2,
      initiative_id: 2,
      name: 'Robotics Lab',
      initiativeName: 'Robotics Lab',
      initiative_name: 'Robotics Lab',
      status: 'Draft',
      categoryLegacyId: 20,
      participant_count: 16,
      createdAt: '2026-05-20T12:00:00Z',
    },
  ],
  categories: [
    { legacyId: 10, categoryName: 'Education', description: 'Academic support programs' },
    { legacyId: 20, categoryName: 'STEM', description: 'Science and technology programs' },
  ],
  reports: [
    {
      id: 1,
      legacyId: 1,
      name: 'Spring Impact Report',
      title: 'Spring Impact Report',
      status: 'published',
      initiativeId: 1,
      initiativeName: 'After-school Tutoring',
      createdAt: '2026-06-02T12:00:00Z',
      results: {
        summary: { totalParticipants: 42 },
        metrics: { totalRows: 42 },
        chartData: { rows: [{ label: 'Attendance', value: 93 }] },
        filteredTableData: [{ metric: 'Attendance', value: '93%' }],
        trendData: [{ variable: 'Attendance', points: [] }],
      },
    },
    {
      id: 2,
      legacyId: 2,
      name: 'Robotics Draft',
      title: 'Robotics Draft',
      status: 'draft',
      initiativeId: 2,
      initiativeName: 'Robotics Lab',
      createdAt: '2026-06-03T12:00:00Z',
    },
  ],
  surveys: [
    { id: 1, legacyId: 1, name: 'Spring Survey', email: 'student@example.org' },
  ],
  templates: [
    { id: 1, legacyId: 1, title: 'Family Feedback', questions: [] },
  ],
  distributions: [
    { distribution_id: 1, title: 'June Outreach', status: 'active' },
  ],
  qrCodes: [
    {
      qrCodeId: 1,
      qrCodeKey: 'survey-june',
      qrType: 'survey_template',
      description: 'Lobby poster',
      stats: { totalScans: 12 },
      isActive: true,
    },
  ],
  goals: [
    {
      legacyId: 1,
      goal_id: 1,
      goalName: 'Attendance',
      goal_name: 'Attendance',
      target_metric: 'attendance',
      target_value: 90,
      current_value: 83,
      score: 92,
      weight: 25,
      updatedAt: '2026-06-03T12:00:00Z',
    },
  ],
  budgets: [
    {
      budget_id: 1,
      initiative_id: 1,
      initiative_name: 'After-school Tutoring',
      fiscal_year: 2026,
      department: 'Programs',
      total: 12000,
      total_spent: 5400,
      personnel: 8000,
      equipment: 2000,
      operations: 1500,
      travel: 500,
    },
  ],
  users: [
    {
      legacyId: 1,
      first_name: 'Ada',
      last_name: 'Admin',
      email: 'ada.admin@example.org',
      user_type: 'admin',
      phone_number: '5551234567',
    },
    {
      legacyId: 2,
      first_name: 'Sam',
      last_name: 'Staff',
      email: 'sam.staff@example.org',
      user_type: 'staff',
    },
  ],
};

const responses = {
  'access.get': () => fixtures.access,
  'notifications.list': () => ({
    notifications: [
      { id: 'n1', type: 'success', message: 'Dashboard smoke fixtures loaded.' },
    ],
  }),
  'account.open': () => ({ opened: true }),
  'auth.logout': () => ({ loggedOut: true }),
  'site.home': () => ({ routed: '/' }),
  'initiatives.list': () => ({ initiatives: fixtures.initiatives }),
  'categories.list': () => ({ categories: fixtures.categories }),
  'reports.list': () => ({ reports: fixtures.reports }),
  'reports.public': () => fixtures.reports.filter((report) => report.status === 'published'),
  'reports.ai.get': () => ({ cached: false, insights: null }),
  'templates.list': () => fixtures.templates,
  'surveys.list': () => ({ surveys: fixtures.surveys }),
  'distributions.list': () => ({ distributions: fixtures.distributions }),
  'qr.list': () => ({ qrCodes: fixtures.qrCodes }),
  'goals.initiatives': () => ({ initiatives: fixtures.initiatives }),
  'goals.list': () => ({ goals: fixtures.goals, overallScore: 92 }),
  'goals.history': () => ({
    history: [
      { goal_id: 1, goal_name: 'Attendance', score: 87, created_at: '2026-06-01' },
      { goal_id: 1, goal_name: 'Attendance', score: 92, created_at: '2026-06-03' },
    ],
  }),
  'budgets.performance': () => ({
    fiscalYears: [2026],
    departments: ['Programs'],
    initiatives: fixtures.initiatives.map((initiative) => ({
      ...initiative,
      budgets: fixtures.budgets.filter((budget) => budget.initiative_id === initiative.initiative_id),
      total: 12000,
      total_spent: 5400,
    })),
  }),
  'budgets.list': () => ({ budgets: fixtures.budgets }),
  'conflicts.list': () => ({
    conflicts: [
      {
        legacyId: 1,
        status: 'pending',
        proposedPatch: { goalName: 'Attendance updated' },
        serverSnapshot: { goalName: 'Attendance' },
      },
    ],
  }),
  'users.list': () => ({ users: fixtures.users }),
  'roles.list': () => ({
    roles: [
      { type: 'admin', name: 'admin', permissions: fixtures.access.permissions, user_count: 1 },
      { type: 'staff', name: 'staff', permissions: ['initiatives.manage', 'reporting.view'], user_count: 1 },
    ],
    allPermissions: fixtures.access.permissions.map((key) => ({ key, label: key })),
  }),
  'audit.search': () => ({
    total: 1,
    rows: [
      {
        legacyId: 1,
        event: 'dashboard.smoke',
        userEmail: 'ada.admin@example.org',
        targetType: 'dashboard',
        targetId: 'local',
        reasonText: 'local smoke fixture',
        createdAt: '2026-06-06T12:00:00Z',
        payload: { ok: true },
      },
    ],
  }),
  'import.schemas': () => ({
    tables: [
      {
        name: 'initiative',
        label: 'Initiatives',
        columns: [
          { name: 'initiative_name', required: true },
          { name: 'status', required: false },
        ],
      },
    ],
  }),
  'profile.get': () => ({
    user: fixtures.users[0],
    submissions: [
      { legacyId: 1, initiative_name: 'After-school Tutoring', submitted_at: '2026-06-01' },
    ],
  }),
};

function json(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function wrapperHtml(port) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>ASRS Dashboard Smoke</title>
  <style>
    html, body { margin: 0; min-height: 100%; background: #f9fafb; }
    iframe { width: 100%; min-height: 100vh; border: 0; display: block; }
  </style>
</head>
<body>
  <iframe title="ASRS Dashboard" src="/dashboard-embed.html"></iframe>
  <script>
    const channel = 'asrs-dashboard';
    const version = 1;
    const responses = ${json(Object.keys(responses))};
    const fixtures = ${json({
      access: fixtures.access,
      url: `http://localhost:${port}`,
    })};

    window.addEventListener('message', (event) => {
      const request = event.data;
      if (!request || request.channel !== channel || request.version !== version) return;
      const handlerName = request.action;
      const available = new Set(responses);
      if (!available.has(handlerName)) {
        event.source.postMessage({
          channel,
          version,
          requestId: request.requestId,
          ok: false,
          error: { code: 'UNKNOWN_ACTION', message: 'No smoke fixture for ' + handlerName },
        }, '*');
        return;
      }
      fetch('/__dashboard-smoke?action=' + encodeURIComponent(handlerName), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request.payload || {}),
      })
        .then((response) => response.json())
        .then((data) => {
          event.source.postMessage({
            channel,
            version,
            requestId: request.requestId,
            ok: true,
            data,
          }, '*');
        })
        .catch((error) => {
          event.source.postMessage({
            channel,
            version,
            requestId: request.requestId,
            ok: false,
            error: { code: 'SMOKE_ERROR', message: error.message },
          }, '*');
        });
    });

    window.__ASRS_DASHBOARD_SMOKE__ = fixtures;
  </script>
</body>
</html>`;
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(wrapperHtml(server.address().port));
      return;
    }

    if (url.pathname === '/dashboard-embed.html') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(await readFile(embedPath, 'utf8'));
      return;
    }

    if (url.pathname === '/__dashboard-smoke') {
      await readBody(request);
      const action = url.searchParams.get('action');
      const handler = responses[action];
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(handler ? handler() : {}));
      return;
    }

    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    response.end(error?.stack || String(error));
  }
});

const requestedPort = Number(process.env.PORT || 0);

server.listen(requestedPort, '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`ASRS dashboard smoke server: http://127.0.0.1:${port}`);
});
