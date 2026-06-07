import { escapeText, formatDate } from '../render.js';

function auditRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.rows)) return value.rows;
  if (value && typeof value === 'object' && Array.isArray(value.entries)) return value.entries;
  return [];
}

export function auditQueryPayload(filters = {}) {
  const limit = Math.min(Number(filters.limit || 50), 1000);
  const page = Math.max(Number(filters.page || 1), 1);
  return {
    q: String(filters.query || filters.q || '').trim(),
    dateFrom: filters.dateFrom || '',
    dateTo: filters.dateTo || '',
    limit,
    offset: (page - 1) * limit,
  };
}

function renderAuditRows(rows) {
  if (rows.length === 0) return '<tr><td colspan="6">No audit entries found.</td></tr>';
  return rows.map((row) => `
    <tr>
      <td>${escapeText(formatDate(row.createdAt || row.created_at))}</td>
      <td>${escapeText(row.userEmail || row.actor || '')}</td>
      <td>${escapeText(row.event || row.action || '')}</td>
      <td>${escapeText(row.targetType || '')}:${escapeText(row.targetId || '')}</td>
      <td>${escapeText(row.reasonText || row.reason || '')}</td>
      <td><pre>${escapeText(JSON.stringify(row.payload || {}, null, 2))}</pre></td>
    </tr>
  `).join('');
}

export async function renderAudit(api) {
  const result = await api.request('audit.search', auditQueryPayload({ limit: 50 }));
  const rows = auditRows(result);

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Audit</p>
        <h2>Audit log</h2>
        <form class="form-grid" data-form="audit">
          <div class="form-field"><label>Search<input name="query" /></label></div>
          <div class="form-field"><label>From<input name="dateFrom" type="date" /></label></div>
          <div class="form-field"><label>To<input name="dateTo" type="date" /></label></div>
          <div class="button-row"><button type="submit" class="button-primary" data-action="audit-search">Search audit</button></div>
        </form>
        <p class="form-help">Showing ${escapeText(rows.length)} of ${escapeText(result.total || rows.length)} entries.</p>
      </section>
      <section class="card">
        <div class="table-wrapper"><table class="data-table"><thead><tr><th>Timestamp</th><th>Actor</th><th>Event</th><th>Target</th><th>Reason</th><th>Payload</th></tr></thead><tbody>${renderAuditRows(rows)}</tbody></table></div>
      </section>
    </div>
  `;
}
