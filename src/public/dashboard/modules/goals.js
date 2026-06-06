import { escapeText, formatDate, statusClass } from '../render.js';

function goalsCollection(value, key = 'goals') {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  return [];
}

function goalId(goal) {
  return goal.goal_id ?? goal.legacyId ?? goal.id ?? '';
}

function goalName(goal) {
  return goal.goal_name || goal.goalName || goal.name || `Goal ${goalId(goal)}`.trim();
}

export function goalScoreLabel(goal = {}) {
  const score = Number(goal.score ?? goal.currentScore ?? 0);
  return `${Number.isFinite(score) ? score.toFixed(1).replace(/\.0$/, '') : '0'}%`;
}

export function validateGoalForm(form = {}) {
  const errors = {};
  if (!form.initiative_id) errors.initiative_id = 'Select an initiative.';
  if (!String(form.goal_name || '').trim()) errors.goal_name = 'Goal name is required.';
  if (!String(form.target_metric || '').trim()) errors.target_metric = 'Target metric is required.';
  if (form.target_value === '' || form.target_value == null) errors.target_value = 'Target value is required.';
  const weight = Number(form.weight);
  if (!Number.isFinite(weight) || weight <= 1 || weight >= 100) {
    errors.weight = 'Weight must be greater than 1 and less than 100.';
  }
  return errors;
}

export function goalPayload(form = {}) {
  return {
    goal_id: form.goal_id ?? form.id,
    initiative_id: Number(form.initiative_id),
    goal_name: String(form.goal_name || '').trim(),
    description: String(form.description || '').trim(),
    target_metric: String(form.target_metric || '').trim(),
    target_value: Number(form.target_value),
    current_value: Number(form.current_value || 0),
    weight: Number(form.weight),
    scoring_method: form.scoring_method || 'linear',
    deadline: form.deadline || null,
    expected_updated_at: form.expected_updated_at || form.updatedAt || null,
  };
}

export function progressSeries(historyData = {}) {
  const rows = goalsCollection(historyData, 'history');
  const byGoal = new Map();
  rows.forEach((row) => {
    const id = row.goal_id ?? row.goalLegacyId ?? row.goalId;
    if (!byGoal.has(id)) {
      byGoal.set(id, {
        goalId: id,
        goalName: row.goal_name || row.goalName || `Goal ${id}`,
        points: [],
      });
    }
    byGoal.get(id).points.push({
      date: row.created_at || row.createdAt || row.date,
      score: Number(row.score ?? row.overallScore ?? 0),
    });
  });
  return [...byGoal.values()];
}

function renderGoalRows(goals) {
  if (goals.length === 0) return '<tr><td colspan="5">No goals are available.</td></tr>';
  return goals.map((goal) => `
    <tr>
      <td>${escapeText(goalName(goal))}</td>
      <td>${escapeText(goal.targetMetric || goal.target_metric || '')}</td>
      <td>${escapeText(goalScoreLabel(goal))}</td>
      <td>${escapeText(goal.weight || 0)}</td>
      <td>
        <div class="button-row">
          <button type="button" class="button" data-action="goal-update" data-id="${escapeText(goalId(goal))}">Update</button>
          <button type="button" class="button-danger" data-action="goal-delete" data-id="${escapeText(goalId(goal))}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderProgress(series) {
  if (series.length === 0) return '<div class="empty-state"><h3>No progress history</h3><p>Snapshots appear after goal updates.</p></div>';
  return series.map((item) => `
    <article class="card">
      <h3>${escapeText(item.goalName)}</h3>
      <div class="button-row">
        ${item.points.map((point) => `
          <span class="status-pill status-neutral">${escapeText(formatDate(point.date))}: ${escapeText(point.score)}%</span>
        `).join('')}
      </div>
    </article>
  `).join('');
}

export async function renderGoals(api) {
  const initiativeData = await api.request('goals.initiatives');
  const initiatives = goalsCollection(initiativeData, 'initiatives');
  const selected = initiatives[0]?.initiative_id || initiatives[0]?.id || '';
  const [goalData, historyData] = await Promise.all([
    selected ? api.request('goals.list', { initiativeId: selected }) : Promise.resolve({ goals: [], overallScore: 0 }),
    selected ? api.request('goals.history', { initiativeId: selected }) : Promise.resolve({ history: [] }),
  ]);
  const goals = goalsCollection(goalData);
  const series = progressSeries(historyData);

  return `
    <div class="dashboard-overview">
      <section class="metric-grid">
        <article class="card metric-card">
          <span class="metric-label">Weighted score</span>
          <strong class="metric-value">${escapeText(goalData.overallScore || 0)}%</strong>
          <span class="metric-detail">Selected initiative</span>
        </article>
        <article class="card metric-card">
          <span class="metric-label">Goals</span>
          <strong class="metric-value">${escapeText(goals.length)}</strong>
          <span class="metric-detail">Tracked outcomes</span>
        </article>
      </section>
      <section class="card">
        <p class="metric-label">Initiative selection</p>
        <h2>Goals & Progress</h2>
        <select data-action="goal-initiative">
          ${initiatives.map((initiative) => `
            <option value="${escapeText(initiative.initiative_id || initiative.id)}">${escapeText(initiative.initiative_name || initiative.name)}</option>
          `).join('')}
        </select>
      </section>
      <section class="card">
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Goal</th><th>Metric</th><th>Score</th><th>Weight</th><th>Actions</th></tr></thead>
            <tbody>${renderGoalRows(goals)}</tbody>
          </table>
        </div>
      </section>
      <form class="card form-grid" data-form="goal">
        <div class="form-field"><label>Goal name<input name="goal_name" /></label></div>
        <div class="form-field"><label>Target metric<input name="target_metric" /></label></div>
        <div class="form-field"><label>Target value<input name="target_value" type="number" /></label></div>
        <div class="form-field"><label>Current value<input name="current_value" type="number" /></label></div>
        <div class="form-field"><label>Weight<input name="weight" type="number" /></label></div>
        <div class="form-field"><label>Scoring method<select name="scoring_method"><option>linear</option><option>threshold</option><option>binary</option></select></label></div>
        <div class="button-row form-field-full"><button type="submit" class="button-primary" data-action="goal-create">Save goal</button></div>
      </form>
      <section class="dashboard-overview">${renderProgress(series)}</section>
    </div>
  `;
}
