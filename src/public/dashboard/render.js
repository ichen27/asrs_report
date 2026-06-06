const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const SUCCESS_STATUSES = new Set(['active', 'published', 'completed', 'resolved']);
const WARNING_STATUSES = new Set(['pending', 'generating', 'in review']);
const DANGER_STATUSES = new Set(['failed', 'deleted', 'rejected']);

export function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

export function formatDate(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  let date;
  try {
    date = new Date(value);
  } catch {
    return String(value);
  }
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function statusClass(status) {
  const value = String(status || '').toLowerCase();

  if (SUCCESS_STATUSES.has(value)) {
    return 'status-success';
  }
  if (WARNING_STATUSES.has(value)) {
    return 'status-warning';
  }
  if (DANGER_STATUSES.has(value)) {
    return 'status-danger';
  }
  return 'status-neutral';
}
