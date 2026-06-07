import { escapeText, formatDate } from '../render.js';

function budgetCollection(value, key = 'budgets') {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  if (value && typeof value === 'object' && Array.isArray(value.initiatives)) return value.initiatives;
  return [];
}

function amount(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

export function budgetTotals(budgets = []) {
  return budgets.reduce((totals, budget) => {
    const allocated = budget.total ?? amount(budget.personnel) + amount(budget.equipment) + amount(budget.operations) + amount(budget.travel);
    const spent = budget.total_spent ?? amount(budget.personnel_spent) + amount(budget.equipment_spent) + amount(budget.operations_spent) + amount(budget.travel_spent);
    totals.allocated += amount(allocated);
    totals.spent += amount(spent);
    totals.remaining = totals.allocated - totals.spent;
    return totals;
  }, { allocated: 0, spent: 0, remaining: 0 });
}

export function fiscalYearFilter(filter = {}) {
  return {
    fiscalYear: filter.fiscalYear ? Number(filter.fiscalYear) : undefined,
    department: String(filter.department || '').trim() || undefined,
  };
}

export function validateBudgetForm(form = {}) {
  const errors = {};
  if (!form.initiativeId) errors.initiativeId = 'Select an initiative.';
  if (!form.fiscalYear) errors.fiscalYear = 'Fiscal year is required.';
  ['personnel', 'equipment', 'operations', 'travel'].forEach((field) => {
    if (form[field] != null && Number(form[field]) < 0) errors[field] = 'Amounts must be non-negative numbers.';
  });
  return errors;
}

export function budgetPayload(form = {}) {
  return {
    budgetId: form.budgetId,
    initiativeId: Number(form.initiativeId),
    fiscalYear: Number(form.fiscalYear),
    department: String(form.department || 'General').trim() || 'General',
    personnel: amount(form.personnel),
    equipment: amount(form.equipment),
    operations: amount(form.operations),
    travel: amount(form.travel),
  };
}

function renderBudgetRows(budgets) {
  if (budgets.length === 0) return '<tr><td colspan="6">No budgets are available.</td></tr>';
  return budgets.map((budget) => {
    const totals = budgetTotals([budget]);
    return `
      <tr>
        <td>${escapeText(budget.initiative_name || budget.initiativeName || budget.initiative_id || '')}</td>
        <td>${escapeText(budget.fiscal_year || budget.fiscalYear || '')}</td>
        <td>${escapeText(budget.department || 'General')}</td>
        <td>${escapeText(totals.allocated)}</td>
        <td>${escapeText(totals.spent)}</td>
        <td>${escapeText(totals.remaining)}</td>
      </tr>
    `;
  }).join('');
}

export async function renderBudgets(api) {
  const [performanceData, budgetData] = await Promise.all([
    api.request('budgets.performance', {}),
    api.request('budgets.list', {}),
  ]);
  const initiatives = budgetCollection(performanceData, 'initiatives');
  const budgets = budgetCollection(budgetData);
  const totals = budgetTotals([
    ...initiatives,
    ...budgets,
  ]);

  return `
    <div class="dashboard-overview">
      <section class="metric-grid">
        <article class="card metric-card"><span class="metric-label">Allocated</span><strong class="metric-value">${escapeText(totals.allocated)}</strong><span class="metric-detail">Budget total</span></article>
        <article class="card metric-card"><span class="metric-label">Spent</span><strong class="metric-value">${escapeText(totals.spent)}</strong><span class="metric-detail">Spend to date</span></article>
        <article class="card metric-card"><span class="metric-label">Remaining</span><strong class="metric-value">${escapeText(totals.remaining)}</strong><span class="metric-detail">Available funds</span></article>
      </section>
      <section class="card">
        <p class="metric-label">Budget performance</p>
        <h2>Budget performance</h2>
        <div class="button-row">
          ${(performanceData.fiscalYears || []).map((year) => `<button type="button" class="button-secondary" data-filter-year="${escapeText(year)}">${escapeText(year)}</button>`).join('')}
        </div>
      </section>
      <section class="card">
        <div class="table-wrapper"><table class="data-table"><thead><tr><th>Initiative</th><th>Fiscal year</th><th>Department</th><th>Allocated</th><th>Spent</th><th>Remaining</th></tr></thead><tbody>${renderBudgetRows(budgets.length ? budgets : initiatives)}</tbody></table></div>
      </section>
      <form class="card form-grid" data-form="budget">
        <div class="form-field"><label>Initiative ID<input name="initiativeId" type="number" /></label></div>
        <div class="form-field"><label>Fiscal year<input name="fiscalYear" type="number" /></label></div>
        <div class="form-field"><label>Department<input name="department" /></label></div>
        <div class="form-field"><label>Personnel<input name="personnel" type="number" /></label></div>
        <div class="form-field"><label>Equipment<input name="equipment" type="number" /></label></div>
        <div class="form-field"><label>Operations<input name="operations" type="number" /></label></div>
        <div class="form-field"><label>Travel<input name="travel" type="number" /></label></div>
        <div class="button-row form-field-full"><button type="submit" class="button-primary" data-action="budget-save">Save budget</button><button type="button" class="button-secondary" data-action="budget-history">History</button></div>
      </form>
    </div>
  `;
}
