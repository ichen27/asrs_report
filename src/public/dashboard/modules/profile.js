import { escapeText, formatDate } from '../render.js';

const PROFILE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function profileSubmissions(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.submissions)) return value.submissions;
  return [];
}

export function validateProfileForm(form = {}) {
  const errors = {};
  if (!String(form.first_name || '').trim()) errors.first_name = 'First name is required.';
  if (!String(form.last_name || '').trim()) errors.last_name = 'Last name is required.';
  if (!PROFILE_EMAIL_PATTERN.test(String(form.email || '').trim())) errors.email = 'Enter a valid email address.';
  const phone = String(form.phone_number || '').replace(/\D/g, '');
  if (phone && phone.length !== 10) errors.phone_number = 'Phone number must be 10 digits.';
  return errors;
}

export function profilePayload(form = {}) {
  return {
    first_name: String(form.first_name || '').trim(),
    last_name: String(form.last_name || '').trim(),
    email: String(form.email || '').trim().toLowerCase(),
    phone_number: form.phone_number ? String(form.phone_number).replace(/\D/g, '') : null,
  };
}

export function profileActionIntent(kind) {
  if (kind === 'account') return { action: 'account.open' };
  if (kind === 'logout') return { action: 'auth.logout' };
  if (kind === 'home') return { action: 'site.home' };
  return { action: null };
}

function renderSubmissionHistory(submissions) {
  if (submissions.length === 0) return '<tr><td colspan="3">No submissions yet.</td></tr>';
  return submissions.map((submission) => `
    <tr>
      <td>${escapeText(submission.initiative_name || '')}</td>
      <td>${escapeText(formatDate(submission.submitted_at || submission.submittedAt))}</td>
      <td>${escapeText(submission.legacyId || submission.id || '')}</td>
    </tr>
  `).join('');
}

export async function renderProfile(api) {
  const profile = await api.request('profile.get');
  const user = profile.user || {};
  const submissions = profileSubmissions(profile);

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Profile</p>
        <h2>${escapeText(`${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email || 'My Profile')}</h2>
        <p>Update ASRS profile fields here. Use Wix account controls for login, password, and credential settings.</p>
      </section>
      <form class="card form-grid" data-form="profile">
        <div class="form-field"><label>First name<input name="first_name" value="${escapeText(user.first_name || '')}" /></label></div>
        <div class="form-field"><label>Last name<input name="last_name" value="${escapeText(user.last_name || '')}" /></label></div>
        <div class="form-field"><label>Email<input name="email" type="email" value="${escapeText(user.email || '')}" /></label></div>
        <div class="form-field"><label>Phone<input name="phone_number" value="${escapeText(user.phone_number || '')}" /></label></div>
        <div class="button-row form-field-full">
          <button type="submit" class="button-primary" data-action="profile-save">Save profile</button>
          <button type="button" class="button-secondary" data-action="account-open">Open Wix account</button>
          <button type="button" class="button-secondary" data-action="auth-logout">Log out</button>
          <button type="button" class="button-danger" data-action="profile-delete">Delete profile</button>
        </div>
      </form>
      <section class="card">
        <p class="metric-label">Submission history</p>
        <div class="table-wrapper"><table class="data-table"><thead><tr><th>Initiative</th><th>Submitted</th><th>ID</th></tr></thead><tbody>${renderSubmissionHistory(submissions)}</tbody></table></div>
      </section>
    </div>
  `;
}
