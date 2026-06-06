import { escapeText } from '../render.js';

function categoryModuleCollection(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.categories)) return value.categories;
  if (value && typeof value === 'object' && Array.isArray(value.items)) return value.items;
  return [];
}

function categoryModuleId(category) {
  return category.legacyId ?? category.id ?? category._id ?? '';
}

function categoryModuleName(category) {
  return category.categoryName || category.category_name || category.name || 'Unnamed category';
}

function categoryLinkedNames(error) {
  if (!Array.isArray(error?.linked)) return '';
  return error.linked
    .map((item) => item.initiative_name || item.name)
    .filter(Boolean)
    .join(', ');
}

export function validateCategoryForm(form = {}) {
  const errors = {};
  if (!String(form.category_name || '').trim()) {
    errors.category_name = 'Category name is required.';
  }
  return errors;
}

export function categoryReassignmentPayload({ sourceId, targetId } = {}) {
  const id = Number(sourceId);
  const reassignmentTarget = Number(targetId);
  if (!id || Number.isNaN(id)) {
    throw new Error('Source category is required.');
  }
  if (!reassignmentTarget || Number.isNaN(reassignmentTarget)) {
    throw new Error('Choose a category to receive linked initiatives.');
  }
  if (id === reassignmentTarget) {
    throw new Error('Choose a different category to receive linked initiatives.');
  }
  return { id, targetId: reassignmentTarget };
}

export function sanitizeCategoryError(error) {
  if (String(error?.message || '').includes('linked initiatives')) {
    const names = categoryLinkedNames(error);
    return names
      ? `Category has linked initiatives. Reassign ${names} before deleting.`
      : 'Category has linked initiatives. Reassign linked initiatives before deleting.';
  }
  if (/not found/i.test(error?.message || '')) {
    return 'Category not found.';
  }
  if (/duplicate|already exists/i.test(error?.message || '')) {
    return 'A category with this name already exists.';
  }
  return 'The category request failed.';
}

function renderCategoryReassignOptions(categories, sourceId) {
  return categories
    .filter((category) => String(categoryModuleId(category)) !== String(sourceId))
    .map((category) => `
      <option value="${escapeText(categoryModuleId(category))}">${escapeText(categoryModuleName(category))}</option>
    `)
    .join('');
}

function renderCategoryTableRows(categories) {
  if (categories.length === 0) {
    return '<tr><td colspan="4">No categories have been created.</td></tr>';
  }

  return categories.map((category) => {
    const id = categoryModuleId(category);
    return `
      <tr>
        <td>${escapeText(categoryModuleName(category))}</td>
        <td>${escapeText(category.description || '')}</td>
        <td>
          <select data-reassign-target="${escapeText(id)}" aria-label="Reassign linked initiatives from ${escapeText(categoryModuleName(category))}">
            <option value="">Choose target</option>
            ${renderCategoryReassignOptions(categories, id)}
          </select>
        </td>
        <td>
          <div class="button-row">
            <button type="button" class="button" data-action="category-update" data-id="${escapeText(id)}">Save</button>
            <button type="button" class="button-secondary" data-action="category-reassign" data-id="${escapeText(id)}">Reassign links</button>
            <button type="button" class="button-danger" data-action="category-delete-confirm" data-id="${escapeText(id)}" data-name="${escapeText(categoryModuleName(category))}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderCategoryCreateForm() {
  return `
    <form class="card form-grid" data-form="category">
      <div class="form-field">
        <label for="category-name">Category name</label>
        <input id="category-name" name="category_name" required />
      </div>
      <div class="form-field">
        <label for="category-description">Description</label>
        <input id="category-description" name="description" />
      </div>
      <div class="button-row form-field-full">
        <button type="submit" class="button-primary" data-action="category-create">Create category</button>
      </div>
    </form>
  `;
}

export async function renderCategories(api) {
  const categoryData = await api.request('categories.list');
  const categories = categoryModuleCollection(categoryData);

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Categories</p>
        <h2>Manage initiative categories</h2>
        <p>Create categories, edit descriptions, delete unused categories, or reassign linked initiatives before deletion.</p>
      </section>
      ${renderCategoryCreateForm()}
      <section class="card">
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Reassign target</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${renderCategoryTableRows(categories)}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}
