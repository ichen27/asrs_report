import { escapeText, formatDate, statusClass } from '../render.js';

const SURVEY_TABS = ['templates', 'submissions', 'distributions', 'qr'];
const QUESTION_TYPES = [
  'text',
  'number',
  'date',
  'boolean',
  'select',
  'multiselect',
  'rating',
  'email',
  'url',
];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function surveyCollection(value, key) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value[key])) return value[key];
  if (value && typeof value === 'object' && Array.isArray(value.items)) return value.items;
  return [];
}

function surveyId(item) {
  return item.id ?? item.legacyId ?? item.distribution_id ?? item.qrCodeId ?? '';
}

function surveyTitle(item) {
  return item.title || item.name || item.formName || item.qrCodeKey || `Record ${surveyId(item)}`.trim();
}

function normalizeEmails(value = []) {
  if (Array.isArray(value)) return value.map((email) => String(email).trim()).filter(Boolean);
  return String(value).split(/[\n,;]/).map((email) => email.trim()).filter(Boolean);
}

export function surveyTabState({ active = 'templates' } = {}) {
  return {
    active: SURVEY_TABS.includes(active) ? active : 'templates',
    tabs: [...SURVEY_TABS],
  };
}

export function createQuestion(type = 'text') {
  const normalizedType = QUESTION_TYPES.includes(type) ? type : 'text';
  const question = {
    question: `New ${normalizedType} question`,
    type: normalizedType,
    required: false,
    options: [],
  };
  if (['select', 'multiselect'].includes(normalizedType)) {
    question.options = ['Option 1'];
  }
  if (normalizedType === 'rating') {
    question.options = ['1', '2', '3', '4', '5'];
  }
  return question;
}

export function updateQuestionOptions(question = {}, change = {}) {
  const options = Array.isArray(question.options) ? [...question.options] : [];
  if (change.action === 'add') {
    options.push(String(change.value || `Option ${options.length + 1}`));
  }
  if (change.action === 'remove') {
    options.splice(Number(change.index), 1);
  }
  if (change.action === 'update') {
    options[Number(change.index)] = String(change.value || '');
  }
  return { ...question, options: options.filter(Boolean) };
}

export function validateTemplate(template = {}) {
  const errors = {};
  const questions = Array.isArray(template.questions) ? template.questions : [];
  if (!String(template.title || '').trim()) {
    errors.title = 'Template title is required.';
  }
  if (questions.length === 0) {
    errors.questions = 'Add at least one question.';
  }
  const builtIns = new Set(questions.map((question) => question.builtIn).filter(Boolean));
  if (!builtIns.has('name') || !builtIns.has('email')) {
    errors.builtIns = 'Name and email questions are required.';
  }
  return errors;
}

export function templatePayload(template = {}) {
  return {
    title: String(template.title || '').trim(),
    description: String(template.description || '').trim(),
    initiative_id: Number(template.initiativeId || template.initiative_id || 1),
    questions: (Array.isArray(template.questions) ? template.questions : []).map((question) => ({
      text: {
        question: String(question.question || question.label || '').trim(),
        type: QUESTION_TYPES.includes(question.type) ? question.type : 'text',
        required: Boolean(question.required),
        options: Array.isArray(question.options) ? question.options : [],
        help_text: question.helpText || question.help_text || null,
        validation_rules: question.validationRules || question.validation_rules || {},
      },
    })),
  };
}

export function validateDistribution(distribution = {}) {
  const errors = {};
  const emails = normalizeEmails(distribution.recipientEmails);
  if (!distribution.templateId) {
    errors.templateId = 'Select a survey template.';
  }
  if (!String(distribution.title || '').trim()) {
    errors.title = 'Distribution title is required.';
  }
  if (!distribution.startDate) {
    errors.startDate = 'Start date is required.';
  }
  if (!distribution.endDate) {
    errors.endDate = 'End date is required.';
  }
  if (distribution.startDate && distribution.endDate && distribution.endDate < distribution.startDate) {
    errors.endDate = 'End date must be on or after the start date.';
  }
  if (emails.length === 0 || emails.some((email) => !EMAIL_PATTERN.test(email))) {
    errors.recipientEmails = 'Enter valid recipient email addresses.';
  }
  return errors;
}

export function distributionPayload(distribution = {}) {
  return {
    survey_template_id: Number(distribution.templateId),
    title: String(distribution.title || '').trim(),
    start_date: distribution.startDate,
    end_date: distribution.endDate,
    recipient_emails: normalizeEmails(distribution.recipientEmails),
    created_by_user_id: distribution.createdByUserId ?? null,
  };
}

export function qrCreatePayload(qr = {}) {
  return {
    qrType: qr.qrType,
    targetId: Number(qr.targetId),
    description: String(qr.description || '').trim(),
    expiresAt: qr.expiresAt || null,
    baseUrl: qr.baseUrl || '',
  };
}

export function qrDownloadPayload(qr = {}) {
  return {
    qrCodeKey: qr.qrCodeKey || qr.key,
    format: qr.format || 'png',
    size: Number(qr.size || 400),
  };
}

export function qrStatusPayload(qr = {}) {
  return {
    id: qr.id ?? qr.qrCodeId,
    patch: { isActive: Boolean(qr.isActive) },
  };
}

export function qrDeletePayload(qr = {}) {
  const id = qr.id ?? qr.qrCodeId;
  if (!id) throw new Error('QR code id is required.');
  return { id };
}

function renderSurveyTabs() {
  const state = surveyTabState();
  const labels = {
    templates: 'Form Builder',
    submissions: 'Submissions',
    distributions: 'Distribution',
    qr: 'QR Codes',
  };
  return `
    <div class="tabs" role="tablist" aria-label="Survey tools">
      ${state.tabs.map((tab) => `
        <button type="button" class="tab${tab === state.active ? ' active' : ''}" role="tab" aria-selected="${tab === state.active}" data-action="surveys-tab" data-tab="${escapeText(tab)}">
          ${escapeText(labels[tab])}
        </button>
      `).join('')}
    </div>
  `;
}

function renderQuestionPalette() {
  return `
    <div class="card">
      <p class="metric-label">Question type palette</p>
      <div class="button-row">
        ${QUESTION_TYPES.map((type) => `
          <button type="button" class="button-secondary" data-action="question-add" data-type="${escapeText(type)}">${escapeText(type)}</button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderTemplateRows(templates) {
  if (templates.length === 0) {
    return '<tr><td colspan="4">No survey templates are available.</td></tr>';
  }
  return templates.map((template) => `
    <tr>
      <td>${escapeText(surveyTitle(template))}</td>
      <td>${escapeText(template.initiative_id || template.initiativeId || '')}</td>
      <td>${escapeText((template.questions || []).length)}</td>
      <td>
        <div class="button-row">
          <button type="button" class="button" data-action="template-edit" data-id="${escapeText(surveyId(template))}">Edit</button>
          <button type="button" class="button-danger" data-action="template-delete" data-id="${escapeText(surveyId(template))}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderSubmissionRows(surveys) {
  if (surveys.length === 0) {
    return '<tr><td colspan="4">No survey submissions are available.</td></tr>';
  }
  return surveys.map((survey) => `
    <tr>
      <td>${escapeText(surveyTitle(survey))}</td>
      <td>${escapeText(survey.email || '')}</td>
      <td>${escapeText(formatDate(survey.submittedAt))}</td>
      <td><button type="button" class="button-danger" data-action="survey-delete" data-id="${escapeText(surveyId(survey))}">Delete</button></td>
    </tr>
  `).join('');
}

function renderDistributionRows(distributions) {
  if (distributions.length === 0) {
    return '<tr><td colspan="5">No distributions have been created.</td></tr>';
  }
  return distributions.map((distribution) => `
    <tr>
      <td>${escapeText(surveyTitle(distribution))}</td>
      <td>${escapeText(formatDate(distribution.start_date))}</td>
      <td>${escapeText(formatDate(distribution.end_date))}</td>
      <td><span class="status-pill ${statusClass(distribution.status)}">${escapeText(distribution.status || 'pending')}</span></td>
      <td>${escapeText(distribution.response_count || 0)}</td>
    </tr>
  `).join('');
}

function renderQrRows(qrCodes) {
  if (qrCodes.length === 0) {
    return '<tr><td colspan="6">No QR codes are available.</td></tr>';
  }
  return qrCodes.map((qr) => `
    <tr>
      <td>${escapeText(qr.qrCodeKey)}</td>
      <td>${escapeText(qr.qrType)}</td>
      <td>${escapeText(qr.templateTitle || qr.targetId || '')}</td>
      <td>${escapeText(qr.stats?.totalScans || 0)}</td>
      <td><span class="status-pill ${qr.isActive === false ? 'status-danger' : 'status-success'}">${escapeText(qr.isActive === false ? 'inactive' : 'active')}</span></td>
      <td>
        <div class="button-row">
          <button type="button" class="button" data-action="qr-download" data-key="${escapeText(qr.qrCodeKey)}">Download</button>
          <button type="button" class="button-secondary" data-action="qr-status" data-id="${escapeText(qr.qrCodeId)}">Toggle</button>
          <button type="button" class="button-danger" data-action="qr-delete" data-id="${escapeText(qr.qrCodeId)}">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderTemplateBuilder(templates) {
  return `
    <section class="card">
      <p class="metric-label">Required information</p>
      <h2>Form Builder</h2>
      <form class="form-grid" data-form="template">
        <div class="form-field">
          <label for="template-title">Template title</label>
          <input id="template-title" name="title" required />
        </div>
        <div class="form-field">
          <label for="template-initiative">Initiative ID</label>
          <input id="template-initiative" name="initiativeId" type="number" />
        </div>
        <div class="form-field form-field-full">
          <label for="template-description">Description</label>
          <textarea id="template-description" name="description"></textarea>
        </div>
        <div class="form-field form-field-full">
          <label for="template-canvas">Custom-question canvas</label>
          <textarea id="template-canvas" name="questions">[]</textarea>
          <span class="form-help">Use Add, Move Up, Move Down, Edit, and Remove controls. Drag and drop is intentionally deferred.</span>
        </div>
        <div class="button-row form-field-full">
          <button type="submit" class="button-primary" data-action="template-save">Preview and save</button>
        </div>
      </form>
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Template</th><th>Initiative</th><th>Questions</th><th>Actions</th></tr></thead>
          <tbody>${renderTemplateRows(templates)}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderDistributionForm(templates) {
  return `
    <section class="card">
      <p class="metric-label">Distribution</p>
      <h2>Create distribution</h2>
      <form class="form-grid" data-form="distribution">
        <div class="form-field">
          <label for="distribution-template">Template</label>
          <select id="distribution-template" name="templateId">
            <option value="">Select template</option>
            ${templates.map((template) => `
              <option value="${escapeText(surveyId(template))}">${escapeText(surveyTitle(template))}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="distribution-title">Title</label>
          <input id="distribution-title" name="title" />
        </div>
        <div class="form-field">
          <label for="distribution-start">Start date</label>
          <input id="distribution-start" name="startDate" type="date" />
        </div>
        <div class="form-field">
          <label for="distribution-end">End date</label>
          <input id="distribution-end" name="endDate" type="date" />
        </div>
        <div class="form-field form-field-full">
          <label for="distribution-emails">Recipient emails</label>
          <textarea id="distribution-emails" name="recipientEmails" placeholder="student@example.org"></textarea>
        </div>
        <div class="button-row form-field-full">
          <button type="submit" class="button-primary" data-action="distribution-create">Create distribution</button>
        </div>
      </form>
    </section>
  `;
}

function renderQrForm(templates) {
  return `
    <section class="card">
      <p class="metric-label">QR Codes</p>
      <h2>Generate QR code</h2>
      <form class="form-grid" data-form="qr">
        <div class="form-field">
          <label for="qr-type">Type</label>
          <select id="qr-type" name="qrType">
            <option value="survey_template">Survey template</option>
            <option value="survey">Survey distribution</option>
            <option value="report">Report</option>
          </select>
        </div>
        <div class="form-field">
          <label for="qr-target">Target</label>
          <select id="qr-target" name="targetId">
            ${templates.map((template) => `
              <option value="${escapeText(surveyId(template))}">${escapeText(surveyTitle(template))}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="qr-expires">Expires</label>
          <input id="qr-expires" name="expiresAt" type="date" />
        </div>
        <div class="form-field">
          <label for="qr-description">Description</label>
          <input id="qr-description" name="description" />
        </div>
        <div class="button-row form-field-full">
          <button type="submit" class="button-primary" data-action="qr-create">Create QR</button>
        </div>
      </form>
    </section>
  `;
}

export async function renderSurveys(api) {
  const [templateData, surveyData, distributionData, qrData] = await Promise.all([
    api.request('templates.list'),
    api.request('surveys.list', {}),
    api.request('distributions.list'),
    api.request('qr.list', { scope: 'survey' }),
  ]);
  const templates = surveyCollection(templateData, 'templates');
  const surveys = surveyCollection(surveyData, 'surveys');
  const distributions = surveyCollection(distributionData, 'distributions');
  const qrCodes = surveyCollection(qrData, 'qrCodes');

  return `
    <div class="dashboard-overview">
      ${renderSurveyTabs()}
      ${renderQuestionPalette()}
      ${renderTemplateBuilder(templates)}
      ${renderDistributionForm(templates)}
      ${renderQrForm(templates)}
      <section class="card">
        <p class="metric-label">Submissions</p>
        <h2>Survey submissions</h2>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Submitted</th><th>Action</th></tr></thead>
            <tbody>${renderSubmissionRows(surveys)}</tbody>
          </table>
        </div>
      </section>
      <section class="card">
        <p class="metric-label">Distributions</p>
        <h2>Survey distribution history</h2>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Start</th><th>End</th><th>Status</th><th>Responses</th></tr></thead>
            <tbody>${renderDistributionRows(distributions)}</tbody>
          </table>
        </div>
      </section>
      <section class="card">
        <p class="metric-label">QR Codes</p>
        <h2>QR activity</h2>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Key</th><th>Type</th><th>Target</th><th>Scans</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${renderQrRows(qrCodes)}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}
