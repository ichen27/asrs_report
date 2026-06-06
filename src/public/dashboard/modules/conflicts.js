import { escapeText, formatDate, statusClass } from '../render.js';

const ALLOWED_PATCH_FIELDS = new Set([
  'goalName',
  'description',
  'targetMetric',
  'targetValue',
  'currentValue',
  'weight',
  'scoringMethod',
  'deadline',
]);

function conflictCollection(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.conflicts)) return value.conflicts;
  return [];
}

function conflictId(conflict) {
  return conflict.legacyId ?? conflict.conflictLegacyId ?? conflict.id ?? '';
}

export function sanitizeConflictPatch(patch = {}) {
  return Object.fromEntries(
    Object.entries(patch || {}).filter(([key]) => ALLOWED_PATCH_FIELDS.has(key)),
  );
}

export function conflictResolutionPayload({ id, action } = {}) {
  if (!id) throw new Error('Conflict id is required.');
  if (!['apply', 'reject'].includes(action)) throw new Error('Choose Apply or Reject.');
  return { conflictLegacyId: id, action };
}

export function conflictStatusLabel(conflict = {}) {
  if (conflict.status === 'pending') return 'Pending review';
  if (conflict.resolution === 'applied_proposal') return 'Applied';
  if (conflict.resolution === 'rejected_proposal') return 'Rejected';
  return conflict.status || 'Unknown';
}

function renderJsonObject(value) {
  return escapeText(JSON.stringify(value || {}, null, 2));
}

function renderConflictCards(conflicts) {
  if (conflicts.length === 0) return '<div class="empty-state"><h3>No pending conflicts</h3><p>Goal edit conflicts will appear here.</p></div>';
  return conflicts.map((conflict) => {
    const patch = sanitizeConflictPatch(conflict.proposedPatch);
    return `
      <article class="card">
        <div class="modal-header">
          <div>
            <p class="metric-label">${escapeText(formatDate(conflict.createdAt))}</p>
            <h2>${escapeText(conflict.initiativeName || `Conflict ${conflictId(conflict)}`)}</h2>
          </div>
          <span class="status-pill ${statusClass(conflict.status)}">${escapeText(conflictStatusLabel(conflict))}</span>
        </div>
        <div class="form-grid">
          <div class="form-field">
            <span class="field-label">Proposed patch</span>
            <pre>${renderJsonObject(patch)}</pre>
          </div>
          <div class="form-field">
            <span class="field-label">Server snapshot</span>
            <pre>${renderJsonObject(conflict.serverSnapshot)}</pre>
          </div>
        </div>
        <div class="button-row">
          <button type="button" class="button-primary" data-action="conflict-apply" data-id="${escapeText(conflictId(conflict))}">Apply proposal</button>
          <button type="button" class="button-danger" data-action="conflict-reject" data-id="${escapeText(conflictId(conflict))}">Reject proposal</button>
          <button type="button" class="button-secondary" data-action="conflict-delete" data-id="${escapeText(conflictId(conflict))}">Delete record</button>
        </div>
      </article>
    `;
  }).join('');
}

export async function renderConflicts(api) {
  const conflictData = await api.request('conflicts.list', { status: 'pending' });
  const conflicts = conflictCollection(conflictData);

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Goal edit conflicts</p>
        <h2>Conflict review</h2>
        <p>Compare the proposed patch with the current server snapshot. Apply or reject requires explicit confirmation.</p>
      </section>
      ${renderConflictCards(conflicts)}
    </div>
  `;
}
