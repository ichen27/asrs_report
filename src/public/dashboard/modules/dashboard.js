import { escapeText, formatDate, statusClass } from '../render.js';

const QUICK_ACTIONS = [
  {
    label: 'New Initiative',
    module: 'initiatives',
    permission: 'initiatives.manage',
  },
  {
    label: 'Build Report',
    module: 'reports',
    permission: 'reporting.view',
  },
  {
    label: 'Distribute Survey',
    module: 'surveys',
    permission: 'surveys.distribute',
  },
  {
    label: 'Manage Users',
    module: 'users',
    permission: 'users.manage',
  },
];

function asArray(value, keys = []) {
  if (Array.isArray(value)) {
    return value;
  }
  if (!value || typeof value !== 'object') {
    return [];
  }
  for (const key of keys) {
    if (Array.isArray(value[key])) {
      return value[key];
    }
  }
  if (Array.isArray(value.items)) {
    return value.items;
  }
  return [];
}

function isForbidden(error) {
  return error?.code === 'FORBIDDEN';
}

async function requestOrEmpty(api, action, payload) {
  try {
    return await api.request(action, payload);
  } catch (error) {
    if (isForbidden(error)) {
      return [];
    }
    throw error;
  }
}

async function requestReports(api) {
  try {
    return await api.request('reports.list', {});
  } catch (error) {
    if (isForbidden(error)) {
      return api.request('reports.public');
    }
    throw error;
  }
}

function itemName(item) {
  return item.name
    || item.initiativeName
    || item.title
    || item.reportName
    || `Record ${item.id || item.legacyId || ''}`.trim();
}

function itemId(item) {
  return item.id ?? item.legacyId ?? item._id ?? '';
}

function participantCount(item) {
  return item.participant_count
    ?? item.participantCount
    ?? item.participants
    ?? 0;
}

function isStatus(item, expected) {
  return String(item.status || '').toLowerCase() === expected;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function displayName(access = {}) {
  return access.displayName
    || access.name
    || String(access.email || 'Member').split('@')[0]
    || 'Member';
}

function visibleQuickActions(permissions = []) {
  const allowed = new Set(Array.isArray(permissions) ? permissions : []);
  return QUICK_ACTIONS.filter((action) => allowed.has(action.permission));
}

export async function loadDashboardData(api) {
  const [initiativeData, reportData, surveyData, notificationData] = await Promise.all([
    requestOrEmpty(api, 'initiatives.list'),
    requestReports(api),
    requestOrEmpty(api, 'surveys.list', {}),
    requestOrEmpty(api, 'notifications.list'),
  ]);

  return {
    initiatives: initiativeData,
    reports: reportData,
    surveys: surveyData,
    notifications: notificationData,
  };
}

export function dashboardViewModel(data = {}) {
  const initiatives = asArray(data.initiatives, ['initiatives']);
  const reports = asArray(data.reports, ['reports']);
  const surveys = asArray(data.surveys, ['surveys']);
  const notifications = asArray(data.notifications, ['notifications']);
  const recentInitiatives = initiatives.slice(0, 5);

  return {
    metrics: {
      activeInitiatives: initiatives.filter((item) => isStatus(item, 'active')).length,
      surveysCollected: surveys.length,
      reportsPublished: reports.filter((item) => isStatus(item, 'published')).length,
      totalInitiatives: initiatives.length,
    },
    recentInitiatives,
    notifications: notifications.slice(0, 8),
  };
}

function renderMetric(label, value, detail) {
  return `
    <article class="card metric-card">
      <span class="metric-label">${escapeText(label)}</span>
      <strong class="metric-value">${escapeText(value)}</strong>
      <span class="metric-detail">${escapeText(detail)}</span>
    </article>
  `;
}

function renderQuickActions(access) {
  const actions = visibleQuickActions(access?.permissions);
  if (actions.length === 0) {
    return '<p class="form-help">No quick actions are available for your current permissions.</p>';
  }

  return `
    <div class="button-row">
      ${actions.map((action) => `
        <button type="button" class="button-secondary" data-action="navigate" data-module="${escapeText(action.module)}">
          ${escapeText(action.label)}
        </button>
      `).join('')}
    </div>
  `;
}

function renderInitiativeRows(initiatives) {
  if (initiatives.length === 0) {
    return '<tr><td colspan="4">No initiatives are available yet.</td></tr>';
  }

  return initiatives.map((initiative) => `
    <tr>
      <td>${escapeText(itemName(initiative))}</td>
      <td><span class="status-pill ${statusClass(initiative.status)}">${escapeText(initiative.status || 'Unknown')}</span></td>
      <td>${escapeText(participantCount(initiative))}</td>
      <td>
        <button type="button" class="button" data-action="open-record" data-module="initiatives" data-id="${escapeText(itemId(initiative))}">
          Open
        </button>
      </td>
    </tr>
  `).join('');
}

function renderNotifications(notifications) {
  if (notifications.length === 0) {
    return '<div class="empty-state"><h3>No notifications</h3><p>Important dashboard updates will appear here.</p></div>';
  }

  return notifications.map((notification) => `
    <article class="toast toast-${escapeText(notification.type || 'neutral')}">
      <strong>${escapeText(notification.title || notification.label || 'Notification')}</strong>
      <p>${escapeText(notification.message || notification.description || '')}</p>
      <small>${escapeText(formatDate(notification.createdAt || notification.timestamp))}</small>
    </article>
  `).join('');
}

export async function renderDashboard(api) {
  const data = await loadDashboardData(api);
  const model = dashboardViewModel(data);
  const access = api.access || {};

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">${escapeText(formatDate(new Date()))}</p>
        <h2>${escapeText(greeting())}, ${escapeText(displayName(access))}</h2>
        <p>Review active initiatives, published reports, survey volume, and notifications from the ASRS operations console.</p>
        ${renderQuickActions(access)}
      </section>

      <section class="metric-grid" aria-label="Dashboard metrics">
        ${renderMetric('Active initiatives', model.metrics.activeInitiatives, 'Currently running')}
        ${renderMetric('Surveys collected', model.metrics.surveysCollected, 'Available responses')}
        ${renderMetric('Published reports', model.metrics.reportsPublished, 'Ready for review')}
        ${renderMetric('Total initiatives', model.metrics.totalInitiatives, 'Across all statuses')}
      </section>

      <section class="card">
        <div class="modal-header">
          <div>
            <p class="metric-label">Recent initiatives</p>
            <h2>Latest activity</h2>
          </div>
          <button type="button" class="button-secondary" data-module="initiatives">View all</button>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Participants</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${renderInitiativeRows(model.recentInitiatives)}</tbody>
          </table>
        </div>
      </section>

      <aside class="card notification-drawer" aria-label="Notifications">
        <div class="modal-header">
          <div>
            <p class="metric-label">Notifications</p>
            <h2>Updates</h2>
          </div>
        </div>
        ${renderNotifications(model.notifications)}
      </aside>
    </div>
  `;
}

export const render = renderDashboard;
