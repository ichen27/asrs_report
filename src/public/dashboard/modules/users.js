import { escapeText } from '../render.js';

const USER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function adminUsersCollection(value, key = 'users') {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  return [];
}

function adminUserName(user) {
  return `${user.first_name || user.firstName || ''} ${user.last_name || user.lastName || ''}`.trim()
    || user.email
    || `User ${user.legacyId || user.id || ''}`.trim();
}

export function userFilters(users = [], filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  const role = String(filters.role || '').trim().toLowerCase();
  return users.filter((user) => {
    const text = `${adminUserName(user)} ${user.email || ''}`.toLowerCase();
    const userRole = String(user.user_type || user.role || '').toLowerCase();
    return (!query || text.includes(query)) && (!role || userRole === role);
  });
}

export function disableSelfDelete(user = {}, access = {}) {
  return String(user.email || '').toLowerCase() === String(access.email || '').toLowerCase();
}

export function userPayload(user = {}) {
  return {
    first_name: String(user.first_name || '').trim(),
    last_name: String(user.last_name || '').trim(),
    email: String(user.email || '').trim().toLowerCase(),
    user_type: user.user_type,
    phone_number: user.phone_number ? String(user.phone_number).replace(/\D/g, '') : null,
  };
}

export function rolePayload(role = {}) {
  return {
    role: role.role,
    name: role.name,
    permissions: Array.isArray(role.permissions) ? role.permissions : [],
  };
}

function renderUserRows(users, access) {
  if (users.length === 0) return '<tr><td colspan="5">No users found.</td></tr>';
  return users.map((user) => {
    const selfDelete = disableSelfDelete(user, access);
    return `
      <tr>
        <td>${escapeText(adminUserName(user))}</td>
        <td>${escapeText(user.email || '')}</td>
        <td><span class="status-pill status-neutral">${escapeText(user.user_type || user.role || 'public')}</span></td>
        <td>${escapeText(user.phone_number || user.phone || '')}</td>
        <td>
          <div class="button-row">
            <button type="button" class="button" data-action="user-role" data-id="${escapeText(user.legacyId)}">Change role</button>
            <button type="button" class="button-danger" data-action="user-delete" data-id="${escapeText(user.legacyId)}"${selfDelete ? ' disabled' : ''}>Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderRoleRows(roles, permissions) {
  if (roles.length === 0) return '<tr><td colspan="4">No roles found.</td></tr>';
  return roles.map((role) => `
    <tr>
      <td>${escapeText(role.type || role.role)}</td>
      <td>${escapeText(role.user_count || 0)}</td>
      <td>${escapeText((role.permissions || []).join(', '))}</td>
      <td>
        <div class="button-row">
          <button type="button" class="button" data-action="role-save" data-role="${escapeText(role.type || role.role)}">Save permissions</button>
          <button type="button" class="button-danger" data-action="role-delete" data-role="${escapeText(role.type || role.role)}"${role.is_system ? ' disabled' : ''}>Delete</button>
        </div>
      </td>
    </tr>
  `).join('') + `
    <tr>
      <td colspan="4">
        <div class="form-help">Available permissions: ${escapeText(permissions.map((permission) => permission.key || permission.label).join(', '))}</div>
      </td>
    </tr>
  `;
}

function renderUserCreateForm(roles) {
  return `
    <form class="card form-grid" data-form="user">
      <p class="form-help form-field-full">Wix Members controls invitations and credentials. This form manages the ASRS profile and role mirror only.</p>
      <div class="form-field"><label>First name<input name="first_name" /></label></div>
      <div class="form-field"><label>Last name<input name="last_name" /></label></div>
      <div class="form-field"><label>Email<input name="email" type="email" /></label></div>
      <div class="form-field"><label>Phone<input name="phone_number" /></label></div>
      <div class="form-field">
        <label>Role<select name="user_type">${roles.map((role) => `<option value="${escapeText(role.type || role.role)}">${escapeText(role.type || role.role)}</option>`).join('')}</select></label>
      </div>
      <div class="button-row form-field-full"><button type="submit" class="button-primary" data-action="user-create">Create user profile</button></div>
    </form>
  `;
}

export async function renderUsers(api) {
  const [userData, roleData] = await Promise.all([
    api.request('users.list'),
    api.request('roles.list'),
  ]);
  const users = adminUsersCollection(userData);
  const roles = adminUsersCollection(roleData, 'roles');
  const permissions = adminUsersCollection(roleData, 'allPermissions');

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Administration</p>
        <h2>Users & Roles</h2>
        <p>Search users, change roles, and manage role permission sets. Backend protections still enforce self-delete and last-admin safety.</p>
      </section>
      ${renderUserCreateForm(roles)}
      <section class="card">
        <div class="form-grid">
          <div class="form-field"><label>Search<input data-filter="user-search" /></label></div>
          <div class="form-field"><label>Role filter<input data-filter="user-role" /></label></div>
        </div>
        <div class="table-wrapper"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Phone</th><th>Actions</th></tr></thead><tbody>${renderUserRows(users, api.access || {})}</tbody></table></div>
      </section>
      <section class="card">
        <p class="metric-label">Roles</p>
        <h2>Permission selection</h2>
        <div class="table-wrapper"><table class="data-table"><thead><tr><th>Role</th><th>Users</th><th>Permissions</th><th>Actions</th></tr></thead><tbody>${renderRoleRows(roles, permissions)}</tbody></table></div>
      </section>
    </div>
  `;
}

export function validateUserPayload(user = {}) {
  const errors = {};
  const payload = userPayload(user);
  if (!payload.first_name) errors.first_name = 'First name is required.';
  if (!payload.last_name) errors.last_name = 'Last name is required.';
  if (!USER_EMAIL_PATTERN.test(payload.email)) errors.email = 'Enter a valid email address.';
  if (!payload.user_type) errors.user_type = 'Select a role.';
  return errors;
}
