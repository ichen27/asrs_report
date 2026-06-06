import { escapeText, statusClass } from '../render.js';

function initiativeCollection(value, key) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  if (value && typeof value === 'object' && Array.isArray(value.items)) return value.items;
  return [];
}

function initiativeName(item) {
  return item.name || item.initiativeName || `Initiative ${item.id || item.legacyId || ''}`.trim();
}

function initiativeId(item) {
  return item.id ?? item.legacyId ?? item._id ?? '';
}

function initiativeStatus(item) {
  return String(item.status || item.settings?.status || 'Draft');
}

function initiativeCategoryId(item) {
  return item.categoryLegacyId
    ?? item.category_id
    ?? item.categoryId
    ?? item.settings?.categoryLegacyId
    ?? item.categoryLegacyIds?.[0]
    ?? null;
}

function initiativeCategoryRecordId(category) {
  return category.legacyId ?? category.id ?? category._id ?? null;
}

function initiativeCategoryRecordName(category) {
  return category.categoryName || category.category_name || category.name || 'Unnamed category';
}

function countByStatus(initiatives, status) {
  return initiatives.filter((item) => initiativeStatus(item).toLowerCase() === status).length;
}

function normalizeJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function categoryNameForInitiative(initiative, categories = []) {
  const selectedId = initiativeCategoryId(initiative);
  const category = categories.find((item) => String(initiativeCategoryRecordId(item)) === String(selectedId));
  return category ? initiativeCategoryRecordName(category) : 'Uncategorized';
}

export function initiativeViewModel({ initiatives = [], categories = [], filters = {} } = {}) {
  const items = initiativeCollection(initiatives, 'initiatives');
  const categoryItems = initiativeCollection(categories, 'categories');
  const query = String(filters.query || '').trim().toLowerCase();
  const status = String(filters.status || '').trim().toLowerCase();
  const filtered = items.filter((item) => {
    const matchesQuery = !query
      || initiativeName(item).toLowerCase().includes(query)
      || categoryNameForInitiative(item, categoryItems).toLowerCase().includes(query);
    const matchesStatus = !status || initiativeStatus(item).toLowerCase() === status;
    return matchesQuery && matchesStatus;
  });

  return {
    metrics: {
      active: countByStatus(items, 'active'),
      draft: countByStatus(items, 'draft'),
      archived: countByStatus(items, 'archived'),
      total: items.length,
    },
    initiatives: items,
    categories: categoryItems,
    filtered,
  };
}

export function hydrateInitiativeForm(initiative = {}) {
  return {
    id: initiativeId(initiative),
    name: initiative.name || initiative.initiativeName || '',
    categoryLegacyId: initiativeCategoryId(initiative) || '',
    description: initiative.description || '',
    attributes: JSON.stringify(initiative.attributes || [], null, 2),
    questions: JSON.stringify(initiative.questions || [], null, 2),
    status: initiativeStatus(initiative),
    public: Boolean(initiative.public ?? initiative.settings?.public),
  };
}

export function validateInitiativeForm(form = {}) {
  const errors = {};
  if (!String(form.name || '').trim()) {
    errors.name = 'Initiative name is required.';
  }
  return errors;
}

export function initiativeSavePayload(form = {}) {
  return {
    name: String(form.name || '').trim(),
    description: String(form.description || '').trim(),
    attributes: normalizeJsonArray(form.attributes),
    questions: normalizeJsonArray(form.questions),
    settings: {
      status: String(form.status || 'Draft'),
      public: Boolean(form.public),
      categoryLegacyId: form.categoryLegacyId ? Number(form.categoryLegacyId) : null,
    },
  };
}

export function deleteInitiativePayload(initiative = {}) {
  const id = initiativeId(initiative);
  if (id === '') {
    throw new Error('Initiative id is required.');
  }
  return { id };
}

function renderInitiativeMetric(label, value, detail) {
  return `
    <article class="card metric-card">
      <span class="metric-label">${escapeText(label)}</span>
      <strong class="metric-value">${escapeText(value)}</strong>
      <span class="metric-detail">${escapeText(detail)}</span>
    </article>
  `;
}

function renderInitiativeCategoryOptions(categories, selectedId = '') {
  return [
    '<option value="">Uncategorized</option>',
    ...categories.map((category) => {
      const id = initiativeCategoryRecordId(category);
      const selected = String(id) === String(selectedId) ? ' selected' : '';
      return `<option value="${escapeText(id)}"${selected}>${escapeText(initiativeCategoryRecordName(category))}</option>`;
    }),
  ].join('');
}

function renderInitiativeForm(categories) {
  return `
    <form class="card form-grid" data-form="initiative">
      <div class="form-field">
        <label for="initiative-name">Initiative name</label>
        <input id="initiative-name" name="name" required />
      </div>
      <div class="form-field">
        <label for="initiative-category">Category</label>
        <select id="initiative-category" name="categoryLegacyId">${renderInitiativeCategoryOptions(categories)}</select>
      </div>
      <div class="form-field">
        <label for="initiative-status">Status</label>
        <select id="initiative-status" name="status">
          <option>Draft</option>
          <option>Active</option>
          <option>Archived</option>
        </select>
      </div>
      <div class="form-field">
        <label for="initiative-public">Public visibility</label>
        <select id="initiative-public" name="public">
          <option value="false">Private</option>
          <option value="true">Public</option>
        </select>
      </div>
      <div class="form-field form-field-full">
        <label for="initiative-description">Description</label>
        <textarea id="initiative-description" name="description"></textarea>
      </div>
      <div class="form-field">
        <label for="initiative-attributes">Attributes JSON</label>
        <textarea id="initiative-attributes" name="attributes">[]</textarea>
      </div>
      <div class="form-field">
        <label for="initiative-questions">Questions JSON</label>
        <textarea id="initiative-questions" name="questions">[]</textarea>
      </div>
      <div class="button-row form-field-full">
        <button type="submit" class="button-primary" data-action="initiative-create">Create initiative</button>
        <button type="button" class="button-secondary" data-action="initiative-update">Save selected</button>
      </div>
    </form>
  `;
}

function renderInitiativesTableRows(model) {
  if (model.filtered.length === 0) {
    return '<tr><td colspan="5">No initiatives match the current filters.</td></tr>';
  }

  return model.filtered.map((initiative) => {
    const id = initiativeId(initiative);
    return `
      <tr>
        <td>${escapeText(initiativeName(initiative))}</td>
        <td>${escapeText(categoryNameForInitiative(initiative, model.categories))}</td>
        <td><span class="status-pill ${statusClass(initiativeStatus(initiative))}">${escapeText(initiativeStatus(initiative))}</span></td>
        <td>${escapeText(initiative.participant_count ?? initiative.participantCount ?? 0)}</td>
        <td>
          <div class="button-row">
            <button type="button" class="button" data-action="initiative-manage" data-id="${escapeText(id)}">Manage</button>
            <button type="button" class="button" data-action="initiative-edit" data-id="${escapeText(id)}">Edit</button>
            <button type="button" class="button-danger" data-action="initiative-delete-confirm" data-id="${escapeText(id)}" data-name="${escapeText(initiativeName(initiative))}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderManagementTabs() {
  return `
    <section class="card" data-panel="initiative-manage">
      <div class="tabs" role="tablist" aria-label="Initiative management">
        <button type="button" class="tab active" role="tab" aria-selected="true" data-action="initiative-tab" data-tab="members">Members</button>
        <button type="button" class="tab" role="tab" aria-selected="false" data-action="initiative-tab" data-tab="participants">Participants</button>
        <button type="button" class="tab" role="tab" aria-selected="false" data-action="initiative-tab" data-tab="submissions">Submissions</button>
      </div>
      <div class="empty-state">
        <h3>Select an initiative to manage members and submissions</h3>
        <p>Member add/remove actions use initiativeMembers.list, initiativeMembers.add, and initiativeMembers.remove.</p>
      </div>
    </section>
  `;
}

export async function renderInitiatives(api) {
  const [initiativeData, categoryData] = await Promise.all([
    api.request('initiatives.list'),
    api.request('categories.list'),
  ]);
  const model = initiativeViewModel({
    initiatives: initiativeData,
    categories: categoryData,
  });

  return `
    <div class="dashboard-overview">
      <section class="metric-grid">
        ${renderInitiativeMetric('Active', model.metrics.active, 'Currently running')}
        ${renderInitiativeMetric('Draft', model.metrics.draft, 'In preparation')}
        ${renderInitiativeMetric('Archived', model.metrics.archived, 'Closed initiatives')}
        ${renderInitiativeMetric('Total', model.metrics.total, 'All initiatives')}
      </section>
      <section class="card">
        <div class="modal-header">
          <div>
            <p class="metric-label">Initiatives</p>
            <h2>Manage initiatives</h2>
          </div>
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label for="initiative-search">Search</label>
            <input id="initiative-search" data-filter="initiative-search" placeholder="Search initiatives or categories" />
          </div>
          <div class="form-field">
            <label for="initiative-status-filter">Status</label>
            <select id="initiative-status-filter" data-filter="initiative-status">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Category</th>
                <th>Status</th>
                <th>Participants</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${renderInitiativesTableRows(model)}</tbody>
          </table>
        </div>
      </section>
      ${renderInitiativeForm(model.categories)}
      ${renderManagementTabs()}
    </div>
  `;
}
