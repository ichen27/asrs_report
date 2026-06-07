import { createRequest, generateRequestId } from '../dashboard-protocol.js';
import { visibleNavigation } from './navigation.js';
import { escapeText } from './render.js';
import { createDashboardState } from './state.js';
import { renderShell } from './shell.js';
import { renderDashboard } from './modules/dashboard.js';
import { renderInitiatives } from './modules/initiatives.js';
import { renderCategories } from './modules/categories.js';
import { renderReports } from './modules/reports.js';
import { renderSurveys } from './modules/surveys.js';
import { renderGoals } from './modules/goals.js';
import { renderBudgets } from './modules/budgets.js';
import { renderConflicts } from './modules/conflicts.js';
import { renderUsers } from './modules/users.js';
import { renderAudit } from './modules/audit.js';
import { renderImport } from './modules/import.js';
import { renderProfile } from './modules/profile.js';

const pending = new Map();
const state = createDashboardState();
const moduleLoaders = {
  dashboard: () => Promise.resolve({ render: renderDashboard }),
  initiatives: () => Promise.resolve({ render: renderInitiatives }),
  reports: () => Promise.resolve({ render: renderReports }),
  surveys: () => Promise.resolve({ render: renderSurveys }),
  goals: () => Promise.resolve({ render: renderGoals }),
  progress: () => Promise.resolve({ render: renderGoals }),
  categories: () => Promise.resolve({ render: renderCategories }),
  users: () => Promise.resolve({ render: renderUsers }),
  audit: () => Promise.resolve({ render: renderAudit }),
  budgets: () => Promise.resolve({ render: renderBudgets }),
  conflicts: () => Promise.resolve({ render: renderConflicts }),
  import: () => Promise.resolve({ render: renderImport }),
  profile: () => Promise.resolve({ render: renderProfile }),
};

let currentAccess = null;
let currentModule = 'dashboard';
let shellHandlersBound = false;

function request(action, payload = {}) {
  const message = createRequest(action, payload);
  return new Promise((resolve, reject) => {
    pending.set(message.requestId, { resolve, reject });
    window.parent.postMessage(message, '*');
  });
}

function contentRoot() {
  return document.querySelector('[data-content]');
}

function renderFatalError(error) {
  const root = document.querySelector('#app');
  const message = error?.message || 'The dashboard could not start.';
  if (root) {
    root.innerHTML = `
      <section class="content">
        <div class="error-state">
          <h2>Dashboard unavailable</h2>
          <p>${escapeText(message)}</p>
          <button type="button" class="button-primary" data-retry-start>Retry</button>
        </div>
      </section>
    `;
  }
}

function moduleTitle(moduleId) {
  const navigation = visibleNavigation(currentAccess?.permissions || []);
  return navigation
    .flatMap((group) => group.items)
    .find((item) => item.id === moduleId)?.label || 'Dashboard';
}

function renderUnavailableModule({ moduleId }) {
  return `
    <div class="empty-state">
      <h2>${escapeText(moduleTitle(moduleId))}</h2>
      <p>This dashboard module will be wired in the next implementation task.</p>
    </div>
  `;
}

function setSidebarOpen(open) {
  const sidebar = document.querySelector('[data-sidebar]');
  const openButton = document.querySelector('[data-open-menu]');
  if (!sidebar || !openButton) return;
  sidebar.classList.toggle('open', open);
  openButton.setAttribute('aria-expanded', String(open));
  if (open) {
    document.querySelector('[data-close-menu]')?.focus();
  } else {
    openButton.focus();
  }
}

function bindShellHandlers() {
  if (shellHandlersBound) {
    return;
  }
  shellHandlersBound = true;

  document.addEventListener('click', async (event) => {
    const target = event.target.closest('button');
    if (!target) return;

    if (target.matches('[data-open-menu]')) {
      setSidebarOpen(true);
      return;
    }
    if (target.matches('[data-close-menu]')) {
      setSidebarOpen(false);
      return;
    }
    if (target.matches('[data-account-menu]')) {
      await request('account.open');
      return;
    }
    if (target.matches('[data-module]')) {
      await activateModule(target.dataset.module);
      setSidebarOpen(false);
    }
    if (target.matches('[data-retry-start]')) {
      await start();
    }
  });
}

async function activateModule(moduleId) {
  if (!moduleLoaders[moduleId]) {
    return;
  }

  currentModule = moduleId;
  const root = contentRoot();
  if (!root) return;

  const requestId = generateRequestId();
  state.startRequest(moduleId, requestId);
  root.innerHTML = '<div class="loading-state"><span class="loading-indicator" aria-hidden="true"></span><span>Loading...</span></div>';
  document.querySelector('[data-page-title]').textContent = moduleTitle(moduleId);
  document.querySelectorAll('[data-module]').forEach((button) => {
    const active = button.dataset.module === moduleId;
    button.classList.toggle('active', active);
    if (active) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });

  try {
    const module = await moduleLoaders[moduleId]();
    const html = await module.render({
      moduleId,
      request,
      state,
      access: currentAccess,
      activateModule,
    });
    if (state.finishRequest(moduleId, requestId, { rendered: true })) {
      root.innerHTML = html;
    }
  } catch (error) {
    state.failRequest(moduleId, requestId, error);
    root.innerHTML = `
      <div class="error-state">
        <h2>${escapeText(moduleTitle(moduleId))} failed to load</h2>
        <p>${escapeText(error?.message || 'The module request failed.')}</p>
        <button type="button" class="button-secondary" data-module="${escapeText(moduleId)}">Retry</button>
      </div>
    `;
  }
}

window.addEventListener('message', (event) => {
  const response = event.data;
  if (response?.channel !== 'asrs-dashboard' || !pending.has(response.requestId)) {
    return;
  }
  const handlers = pending.get(response.requestId);
  pending.delete(response.requestId);
  if (response.ok) {
    handlers.resolve(response.data);
  } else {
    handlers.reject(response.error);
  }
});

async function start() {
  bindShellHandlers();
  currentAccess = await request('access.get');
  const root = document.querySelector('#app');
  root.innerHTML = renderShell({
    navigation: visibleNavigation(currentAccess?.permissions),
    activeModule: currentModule,
    access: currentAccess,
  });
  await activateModule(currentModule);
}

start().catch(renderFatalError);
