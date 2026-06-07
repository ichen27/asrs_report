import { escapeText, formatDate, statusClass } from '../render.js';

const WIZARD_LABELS = ['Configuration', 'Trends', 'Preview & Generate'];

function reportCollection(value, key = 'reports') {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  if (value && typeof value === 'object' && Array.isArray(value.items)) return value.items;
  return [];
}

function reportId(report) {
  return report.id ?? report.legacyId ?? report._id ?? '';
}

function reportName(report) {
  return report.name || report.reportName || report.title || `Report ${reportId(report)}`.trim();
}

function reportStatus(report) {
  return String(report.status || 'draft').toLowerCase();
}

function reportInitiativeId(report) {
  return report.initiativeId ?? report.initiativeLegacyId ?? report.initiative_id ?? '';
}

function reportInitiativeName(report) {
  return report.initiativeName || report.initiative_name || 'Unassigned';
}

function reportDateValue(report) {
  return report.createdAt || report.created_at || report.generatedAt || '';
}

function dateInRange(report, startDate, endDate) {
  const value = reportDateValue(report);
  if (!value) return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return true;
  if (startDate && date < new Date(`${startDate}T00:00:00Z`)) return false;
  if (endDate && date > new Date(`${endDate}T23:59:59Z`)) return false;
  return true;
}

function isPublished(report) {
  return ['published', 'completed'].includes(reportStatus(report));
}

function asNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function visibleRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.rows)) return value.rows;
  return [];
}

export function reportViewModel({ reports = [], mode = 'management', filters = {} } = {}) {
  const items = reportCollection(reports);
  const query = String(filters.query || '').trim().toLowerCase();
  const status = String(filters.status || '').trim().toLowerCase();
  const initiativeId = String(filters.initiativeId || '').trim();
  const filtered = items.filter((report) => {
    const text = `${reportName(report)} ${reportInitiativeName(report)}`.toLowerCase();
    if (mode === 'published' && !isPublished(report)) return false;
    if (query && !text.includes(query)) return false;
    if (status && reportStatus(report) !== status) return false;
    if (initiativeId && String(reportInitiativeId(report)) !== initiativeId) return false;
    return dateInRange(report, filters.startDate, filters.endDate);
  });

  return {
    reports: items,
    filtered,
    metrics: {
      published: items.filter((report) => reportStatus(report) === 'published').length,
      drafts: items.filter((report) => reportStatus(report) === 'draft').length,
      completed: items.filter((report) => reportStatus(report) === 'completed').length,
      total: items.length,
    },
  };
}

export function validateReportConfiguration(form = {}) {
  const errors = {};
  if (!form.initiativeId) {
    errors.initiativeId = 'Select an initiative.';
  }
  if (!String(form.name || '').trim()) {
    errors.name = 'Report name is required.';
  }
  return errors;
}

export function validateTrendConfiguration(config = {}) {
  const errors = {};
  if (config.enabledCalc && (!Array.isArray(config.variables) || config.variables.length === 0)) {
    errors.variables = 'Choose at least one variable for trend calculation.';
  }
  return errors;
}

export function wizardState({ step = 1 } = {}) {
  const current = Math.min(Math.max(Number(step) || 1, 1), WIZARD_LABELS.length);
  return {
    current,
    labels: [...WIZARD_LABELS],
  };
}

export function reportStatusPayload({ id, status } = {}) {
  if (!id) throw new Error('Report id is required.');
  return { id, body: { status } };
}

export function reorderReportsPayload(reports = []) {
  return {
    order: reports.map((report, index) => ({
      id: reportId(report),
      display_order: index + 1,
    })),
  };
}

export function deleteReportPayload({ id, reason = '' } = {}) {
  if (!id) throw new Error('Report id is required.');
  return { id, reason: String(reason || '').trim() };
}

export function comparisonSelection(ids = [], max = 3) {
  return ids.slice(0, max);
}

export function normalizeReportSnapshot(snapshot = {}) {
  const results = snapshot.results || snapshot.reportData?.results || {};
  return {
    summary: results.summary || {},
    metrics: results.metrics || {},
    chartRows: visibleRows(results.chartData),
    tableRows: Array.isArray(results.filteredTableData) ? results.filteredTableData : [],
    trends: Array.isArray(results.trendData) ? results.trendData : [],
    explainability: results.explainability || {},
    aiInsights: results.aiInsights || null,
  };
}

function renderReportMetric(label, value, detail) {
  return `
    <article class="card metric-card">
      <span class="metric-label">${escapeText(label)}</span>
      <strong class="metric-value">${escapeText(value)}</strong>
      <span class="metric-detail">${escapeText(detail)}</span>
    </article>
  `;
}

function renderReportRows(reports) {
  if (reports.length === 0) {
    return '<tr><td colspan="6">No reports match the current filters.</td></tr>';
  }

  return reports.map((report) => `
    <tr>
      <td><input type="checkbox" data-compare-report="${escapeText(reportId(report))}" aria-label="Compare ${escapeText(reportName(report))}" /></td>
      <td>${escapeText(reportName(report))}</td>
      <td>${escapeText(reportInitiativeName(report))}</td>
      <td><span class="status-pill ${statusClass(reportStatus(report))}">${escapeText(reportStatus(report))}</span></td>
      <td>${escapeText(formatDate(reportDateValue(report)))}</td>
      <td>
        <div class="button-row">
          <button type="button" class="button" data-action="report-view" data-id="${escapeText(reportId(report))}">View</button>
          <button type="button" class="button" data-action="report-edit" data-id="${escapeText(reportId(report))}">Edit</button>
          <button type="button" class="button-secondary" data-action="report-ai-generate" data-id="${escapeText(reportId(report))}">AI retry</button>
          <button type="button" class="button-danger" data-action="report-delete-confirm" data-id="${escapeText(reportId(report))}" data-name="${escapeText(reportName(report))}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderReportTabs() {
  return `
    <div class="tabs" role="tablist" aria-label="Report views">
      <button type="button" class="tab active" role="tab" aria-selected="true" data-action="reports-tab" data-tab="published">Published Reports</button>
      <button type="button" class="tab" role="tab" aria-selected="false" data-action="reports-tab" data-tab="management">Management</button>
    </div>
  `;
}

function renderReportWizard(initiatives) {
  const state = wizardState({ step: 1 });
  return `
    <section class="card">
      <p class="metric-label">Create report</p>
      <h2>Report builder</h2>
      <ol class="stepper">
        ${state.labels.map((label, index) => `
          <li class="step${index + 1 === state.current ? ' active' : ''}">
            <span class="step-marker">${escapeText(index + 1)}</span>
            <span>${escapeText(label)}</span>
          </li>
        `).join('')}
      </ol>
      <form class="form-grid" data-form="report">
        <div class="form-field">
          <label for="report-initiative">Initiative</label>
          <select id="report-initiative" name="initiativeId">
            <option value="">Select initiative</option>
            ${initiatives.map((initiative) => `
              <option value="${escapeText(initiative.id ?? initiative.legacyId)}">${escapeText(initiative.name || initiative.initiativeName)}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="report-name">Report name</label>
          <input id="report-name" name="name" required />
        </div>
        <div class="form-field form-field-full">
          <label for="report-description">Description</label>
          <textarea id="report-description" name="description"></textarea>
        </div>
        <div class="form-field">
          <label for="report-trend-vars">Trend variables</label>
          <input id="report-trend-vars" name="trendVariables" placeholder="Score, attendance" />
        </div>
        <div class="form-field">
          <label for="report-ai">AI insights</label>
          <select id="report-ai" name="includeAiInsights">
            <option value="false">Generate without AI</option>
            <option value="true">Include AI insights</option>
          </select>
        </div>
        <div class="button-row form-field-full">
          <button type="submit" class="button-primary" data-action="report-create">Preview &amp; Generate</button>
        </div>
      </form>
    </section>
  `;
}

function renderReportViewer(report) {
  const snapshot = normalizeReportSnapshot(report.reportData || report.snapshot || {});
  return `
    <section class="card" data-panel="report-viewer">
      <p class="metric-label">Report viewer</p>
      <h2>${escapeText(reportName(report))}</h2>
      <div class="metric-grid">
        ${renderReportMetric('Rows', snapshot.metrics.totalRows || snapshot.tableRows.length, 'Filtered table rows')}
        ${renderReportMetric('Participants', snapshot.summary.totalParticipants || 0, 'Snapshot summary')}
        ${renderReportMetric('Trends', snapshot.trends.length, 'Configured trend series')}
        ${renderReportMetric('Explainability', snapshot.explainability.outputRowCount || 0, 'Output rows')}
      </div>
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Chart label</th><th>Value</th></tr></thead>
          <tbody>
            ${(snapshot.chartRows.length ? snapshot.chartRows : [{ label: 'No chart data', value: 0 }]).map((row) => `
              <tr><td>${escapeText(row.label || row.name || 'Value')}</td><td>${escapeText(asNumber(row.value ?? row.count))}</td></tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="empty-state">
        <h3>AI insight status</h3>
        <p>${escapeText(snapshot.aiInsights?.summary || 'No cached AI insight yet.')}</p>
        <button type="button" class="button-secondary" data-action="report-ai-generate" data-id="${escapeText(reportId(report))}">Retry AI insights</button>
      </div>
    </section>
  `;
}

export async function renderReports(api) {
  const [reportData, publicData, initiativeData] = await Promise.all([
    api.request('reports.list', {}),
    api.request('reports.public'),
    api.request('initiatives.list'),
  ]);
  const reports = reportCollection(reportData);
  const publicReports = reportCollection(publicData);
  const initiatives = reportCollection(initiativeData, 'initiatives');
  const management = reportViewModel({ reports, mode: 'management' });
  const published = reportViewModel({ reports: publicReports.length ? publicReports : reports, mode: 'published' });
  const firstReport = management.reports[0] || published.filtered[0] || {};

  return `
    <div class="dashboard-overview">
      ${renderReportTabs()}
      <section class="metric-grid">
        ${renderReportMetric('Published', management.metrics.published, 'Visible reports')}
        ${renderReportMetric('Drafts', management.metrics.drafts, 'In progress')}
        ${renderReportMetric('Completed', management.metrics.completed, 'Generated')}
        ${renderReportMetric('Total', management.metrics.total, 'All reports')}
      </section>
      <section class="card">
        <div class="modal-header">
          <div>
            <p class="metric-label">Management</p>
            <h2>Report management</h2>
          </div>
          <button type="button" class="button-secondary" data-action="reports-reorder">Save order</button>
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label for="report-search">Search</label>
            <input id="report-search" data-filter="report-search" placeholder="Search reports" />
          </div>
          <div class="form-field">
            <label for="report-status-filter">Status</label>
            <select id="report-status-filter" data-filter="report-status">
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Compare</th>
                <th>Name</th>
                <th>Initiative</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${renderReportRows(management.filtered)}</tbody>
          </table>
        </div>
        <div class="button-row">
          <button type="button" class="button-secondary" data-action="reports-compare">Compare selected reports</button>
          <span class="form-help">Select up to three reports.</span>
        </div>
      </section>
      ${renderReportViewer(firstReport)}
      ${renderReportWizard(initiatives)}
      <section class="card">
        <p class="metric-label">Published Reports</p>
        <h2>Public report library</h2>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Name</th><th>Initiative</th><th>Status</th></tr></thead>
            <tbody>
              ${published.filtered.map((report) => `
                <tr>
                  <td>${escapeText(reportName(report))}</td>
                  <td>${escapeText(reportInitiativeName(report))}</td>
                  <td><span class="status-pill ${statusClass(reportStatus(report))}">${escapeText(reportStatus(report))}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="3">No published reports are available.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}
