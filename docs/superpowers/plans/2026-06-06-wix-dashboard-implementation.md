# Wix Single-Page Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a members-only Wix dashboard that reproduces the original TM17 Next.js operations console and connects every screen to the stabilized Velo backend.

**Architecture:** Keep the dashboard application source in the repository as vanilla HTML, CSS, and JavaScript modules, then generate one self-contained HTML artifact for the Wix HTML Component. A small Wix page bridge validates component messages and dispatches them through a fixed action registry to existing `.jsw` functions. Backend permission checks remain authoritative.

**Tech Stack:** Wix Velo Classic, Wix HTML Component messaging, vanilla JavaScript and CSS, Vitest, existing mocked Wix runtime, Wix CLI preview, agent-browser.

---

## File Structure

Create these focused files:

```text
src/public/dashboard/
  app.js                    application bootstrap and request client
  state.js                  application state and stale-response protection
  navigation.js             permission-aware navigation model
  render.js                 DOM-safe shared render helpers
  shell.js                  sidebar, top bar, modal, toast, responsive shell
  styles.css                original Next.js console design tokens/layout
  modules/
    dashboard.js
    initiatives.js
    reports.js
    surveys.js
    goals.js
    categories.js
    budgets.js
    users.js
    audit.js
    conflicts.js
    import.js
    profile.js
src/public/dashboard-protocol.js
src/public/dashboard-bridge.js
src/public/dashboard-embed.html       generated, self-contained Wix artifact
tools/build-dashboard-embed.mjs
test/dashboard-protocol.test.js
test/dashboard-navigation.test.js
test/dashboard-state.test.js
test/dashboard-render.test.js
test/dashboard-bridge.test.js
test/dashboard-modules.test.js
docs/operations/wix-dashboard-editor-setup.md
```

The Wix Editor creates the actual dashboard page code filename. After sync, it
will be modified to call `installDashboardBridge($w('#dashboardApp'))`.

---

### Task 1: Establish The Dashboard Protocol

**Files:**
- Create: `src/public/dashboard-protocol.js`
- Create: `test/dashboard-protocol.test.js`

- [ ] **Step 1: Write failing protocol tests**

```js
import { describe, expect, test } from 'vitest';
import {
  createRequest,
  createSuccess,
  createFailure,
  parseRequest,
} from '../src/public/dashboard-protocol.js';

describe('dashboard protocol', () => {
  test('creates and parses a versioned request', () => {
    const request = createRequest('initiatives.list', { page: 1 }, 'req-1');
    expect(parseRequest(request)).toEqual({
      channel: 'asrs-dashboard',
      version: 1,
      requestId: 'req-1',
      action: 'initiatives.list',
      payload: { page: 1 },
    });
  });

  test('rejects malformed and oversized requests', () => {
    expect(() => parseRequest({ action: 'initiatives.list' }))
      .toThrow('INVALID_REQUEST');
    expect(() => parseRequest({
      channel: 'asrs-dashboard',
      version: 1,
      requestId: 'req-2',
      action: 'import.preview',
      payload: { fileContent: 'x'.repeat(1_000_001) },
    })).toThrow('PAYLOAD_TOO_LARGE');
  });

  test('creates correlated success and failure responses', () => {
    expect(createSuccess('req-1', { items: [] })).toMatchObject({
      requestId: 'req-1',
      ok: true,
    });
    expect(createFailure('req-2', 'FORBIDDEN', 'Access denied')).toMatchObject({
      requestId: 'req-2',
      ok: false,
      error: { code: 'FORBIDDEN', message: 'Access denied' },
    });
  });
});
```

- [ ] **Step 2: Verify RED**

Run:

```bash
npx vitest run test/dashboard-protocol.test.js
```

Expected: failure because `dashboard-protocol.js` does not exist.

- [ ] **Step 3: Implement the protocol**

```js
export const DASHBOARD_CHANNEL = 'asrs-dashboard';
export const DASHBOARD_VERSION = 1;
export const MAX_MESSAGE_BYTES = 1_000_000;

function encodedSize(value) {
  return JSON.stringify(value).length;
}

export function createRequest(action, payload = {}, requestId = crypto.randomUUID()) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    action,
    payload,
  };
}

export function parseRequest(value) {
  if (
    !value ||
    value.channel !== DASHBOARD_CHANNEL ||
    value.version !== DASHBOARD_VERSION ||
    typeof value.requestId !== 'string' ||
    typeof value.action !== 'string' ||
    !value.payload ||
    typeof value.payload !== 'object' ||
    Array.isArray(value.payload)
  ) {
    throw new Error('INVALID_REQUEST');
  }
  if (encodedSize(value) > MAX_MESSAGE_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  return value;
}

export function createSuccess(requestId, data) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    ok: true,
    data,
  };
}

export function createFailure(requestId, code, message) {
  return {
    channel: DASHBOARD_CHANNEL,
    version: DASHBOARD_VERSION,
    requestId,
    ok: false,
    error: { code, message },
  };
}
```

- [ ] **Step 4: Verify GREEN**

```bash
npx vitest run test/dashboard-protocol.test.js
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/public/dashboard-protocol.js test/dashboard-protocol.test.js
git commit -m "feat: define Wix dashboard message protocol"
```

---

### Task 2: Define Permission-Aware Navigation

**Files:**
- Create: `src/public/dashboard/navigation.js`
- Create: `test/dashboard-navigation.test.js`

- [ ] **Step 1: Write failing navigation tests**

```js
import { describe, expect, test } from 'vitest';
import { visibleNavigation } from '../src/public/dashboard/navigation.js';

describe('dashboard navigation', () => {
  test('public members see only dashboard and profile', () => {
    expect(visibleNavigation([]).flatMap((group) => group.items.map((item) => item.id)))
      .toEqual(['dashboard', 'profile']);
  });

  test('staff modules follow permission keys', () => {
    const ids = visibleNavigation([
      'initiatives.manage',
      'reporting.view',
      'surveys.distribute',
      'goals.manage',
    ]).flatMap((group) => group.items.map((item) => item.id));
    expect(ids).toEqual([
      'dashboard',
      'initiatives',
      'reports',
      'surveys',
      'goals',
      'profile',
    ]);
  });

  test('admin permissions expose all operations modules', () => {
    const ids = visibleNavigation([
      'initiatives.manage',
      'reporting.view',
      'surveys.distribute',
      'goals.manage',
      'performance.view',
      'users.manage',
      'audit.view',
      'budgets.manage',
      'conflicts.manage',
      'import.manage',
    ]).flatMap((group) => group.items.map((item) => item.id));
    expect(ids).toContain('users');
    expect(ids).toContain('import');
    expect(ids).toContain('profile');
  });
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-navigation.test.js
```

Expected: missing module failure.

- [ ] **Step 3: Implement the navigation model**

```js
const GROUPS = [
  {
    label: 'Main',
    items: [
      { id: 'dashboard', label: 'Dashboard', permission: null },
      { id: 'initiatives', label: 'Initiatives', permission: 'initiatives.manage' },
      { id: 'reports', label: 'Reports', permission: 'reporting.view' },
      { id: 'surveys', label: 'Surveys', permission: 'surveys.distribute' },
    ],
  },
  {
    label: 'Analytics',
    items: [
      { id: 'goals', label: 'Goals & Scoring', permission: 'goals.manage' },
      { id: 'progress', label: 'Progress', permission: 'performance.view' },
      { id: 'categories', label: 'Categories', permission: 'initiatives.manage' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { id: 'users', label: 'User Management', permission: 'users.manage' },
      { id: 'audit', label: 'Audit Logs', permission: 'audit.view' },
      { id: 'budgets', label: 'Budgets', permission: 'budgets.manage' },
      { id: 'conflicts', label: 'Conflicts', permission: 'conflicts.manage' },
      { id: 'import', label: 'Import', permission: 'import.manage' },
    ],
  },
  {
    label: 'Account',
    items: [{ id: 'profile', label: 'My Profile', permission: null }],
  },
];

export function visibleNavigation(permissions = []) {
  const allowed = new Set(permissions);
  return GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || allowed.has(item.permission)),
    }))
    .filter((group) => group.items.length);
}
```

- [ ] **Step 4: Verify GREEN and commit**

```bash
npx vitest run test/dashboard-navigation.test.js
git add src/public/dashboard/navigation.js test/dashboard-navigation.test.js
git commit -m "feat: map dashboard navigation to permissions"
```

---

### Task 3: Build Application State And Request Correlation

**Files:**
- Create: `src/public/dashboard/state.js`
- Create: `test/dashboard-state.test.js`

- [ ] **Step 1: Write failing state tests**

```js
import { describe, expect, test } from 'vitest';
import { createDashboardState } from '../src/public/dashboard/state.js';

test('ignores stale responses for a replaced request', () => {
  const state = createDashboardState();
  state.startRequest('reports', 'req-old');
  state.startRequest('reports', 'req-new');
  expect(state.finishRequest('reports', 'req-old', { reports: ['old'] })).toBe(false);
  expect(state.finishRequest('reports', 'req-new', { reports: ['new'] })).toBe(true);
  expect(state.getModule('reports').data).toEqual({ reports: ['new'] });
});

test('invalidates module data after a mutation', () => {
  const state = createDashboardState();
  state.startRequest('initiatives', 'req-1');
  state.finishRequest('initiatives', 'req-1', { initiatives: [] });
  state.invalidate('initiatives');
  expect(state.getModule('initiatives').loaded).toBe(false);
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-state.test.js
```

- [ ] **Step 3: Implement state**

```js
export function createDashboardState() {
  const modules = new Map();

  function getModule(id) {
    if (!modules.has(id)) {
      modules.set(id, {
        loaded: false,
        loading: false,
        requestId: null,
        data: null,
        error: null,
      });
    }
    return modules.get(id);
  }

  return {
    getModule,
    startRequest(id, requestId) {
      Object.assign(getModule(id), { loading: true, requestId, error: null });
    },
    finishRequest(id, requestId, data) {
      const module = getModule(id);
      if (module.requestId !== requestId) return false;
      Object.assign(module, { loaded: true, loading: false, data, error: null });
      return true;
    },
    failRequest(id, requestId, error) {
      const module = getModule(id);
      if (module.requestId !== requestId) return false;
      Object.assign(module, { loading: false, error });
      return true;
    },
    invalidate(id) {
      Object.assign(getModule(id), { loaded: false, data: null });
    },
  };
}
```

- [ ] **Step 4: Verify and commit**

```bash
npx vitest run test/dashboard-state.test.js
git add src/public/dashboard/state.js test/dashboard-state.test.js
git commit -m "feat: add dashboard request state management"
```

---

### Task 4: Create Safe Render Helpers And Shared Shell

**Files:**
- Create: `src/public/dashboard/render.js`
- Create: `src/public/dashboard/shell.js`
- Create: `src/public/dashboard/styles.css`
- Create: `test/dashboard-render.test.js`

- [ ] **Step 1: Write failing safe-render tests**

```js
import { describe, expect, test } from 'vitest';
import {
  escapeText,
  formatDate,
  statusClass,
} from '../src/public/dashboard/render.js';

test('escapes user-provided HTML', () => {
  expect(escapeText('<img src=x onerror=alert(1)>'))
    .toBe('&lt;img src=x onerror=alert(1)&gt;');
});

test('maps status values to constrained classes', () => {
  expect(statusClass('published')).toBe('status-success');
  expect(statusClass('failed')).toBe('status-danger');
  expect(statusClass('unexpected')).toBe('status-neutral');
});

test('formats absent dates as an em dash', () => {
  expect(formatDate(null)).toBe('—');
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-render.test.js
```

- [ ] **Step 3: Implement helpers**

```js
const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function statusClass(status) {
  const value = String(status || '').toLowerCase();
  if (['active', 'published', 'completed', 'resolved'].includes(value)) {
    return 'status-success';
  }
  if (['pending', 'generating', 'in review'].includes(value)) {
    return 'status-warning';
  }
  if (['failed', 'deleted', 'rejected'].includes(value)) {
    return 'status-danger';
  }
  return 'status-neutral';
}
```

- [ ] **Step 4: Implement shell markup**

`shell.js` exports:

```js
export function renderShell({ navigation, activeModule, access }) {
  return `
    <aside class="sidebar" data-sidebar>
      <button class="sidebar-close" data-close-menu aria-label="Close navigation">×</button>
      <div class="brand">
        <div class="brand-mark">ASRS</div>
        <div><strong>ASRS Initiatives</strong><span>Reporting System</span></div>
      </div>
      <nav>${renderNavigation(navigation, activeModule)}</nav>
      <div class="sidebar-user">
        <span class="avatar">${escapeText(initials(access))}</span>
        <span><strong>${escapeText(access.email || 'Member')}</strong>
        <small>${escapeText(access.role || 'public')}</small></span>
      </div>
    </aside>
    <main class="workspace">
      <header class="topbar">
        <button data-open-menu class="menu-button" aria-label="Open navigation">☰</button>
        <h1 data-page-title>Dashboard</h1>
        <input data-global-search placeholder="Search initiatives, reports..." />
        <button data-notifications aria-label="Notifications">🔔</button>
        <button data-account-menu class="avatar">${escapeText(initials(access))}</button>
      </header>
      <section class="content" data-content></section>
      <div class="toast-region" data-toast-region></div>
      <div class="modal-root" data-modal-root></div>
    </main>
  `;
}
```

Also define private `renderNavigation()` and `initials()` helpers using
`escapeText()`.

- [ ] **Step 5: Reproduce the original design tokens**

`styles.css` begins with:

```css
:root {
  --bg: #f9fafb;
  --surface: #ffffff;
  --surface-muted: #f3f4f6;
  --primary: #e67e22;
  --primary-hover: #d35400;
  --text: #111827;
  --text-muted: #6b7280;
  --text-light: #9ca3af;
  --border: #e5e7eb;
  --success: #10b981;
  --warning: #f59e0b;
  --danger: #ef4444;
  font-family: Arial, Helvetica, sans-serif;
}

* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; background: var(--bg); color: var(--text); }
.app { min-height: 100vh; display: grid; grid-template-columns: 260px minmax(0, 1fr); }
.sidebar { position: sticky; top: 0; height: 100vh; background: white; border-right: 1px solid var(--border); }
.topbar { height: 64px; display: flex; align-items: center; gap: 24px; padding: 0 32px; background: white; border-bottom: 1px solid var(--border); }
.content { padding: 32px; }
.card { background: white; border: 1px solid var(--border); border-radius: 12px; padding: 24px; }
.button-primary { background: var(--primary); color: white; border: 0; border-radius: 8px; padding: 12px 18px; }
.data-table { width: 100%; border-collapse: collapse; }
.data-table th { color: var(--text-muted); font-size: 12px; letter-spacing: .08em; text-align: left; }
.data-table th, .data-table td { padding: 14px 16px; border-bottom: 1px solid var(--border); }
@media (max-width: 1024px) {
  .app { grid-template-columns: 1fr; }
  .sidebar { position: fixed; z-index: 20; width: 260px; transform: translateX(-100%); }
  .sidebar.open { transform: translateX(0); }
}
@media (max-width: 600px) {
  .topbar { padding: 0 16px; gap: 12px; }
  .content { padding: 24px 16px; }
  .metric-grid { grid-template-columns: 1fr; }
  .form-grid { grid-template-columns: 1fr; }
}
```

Complete the file with styles for navigation, tabs, metric grids, forms,
status pills, modals, toasts, steppers, empty states, and horizontal table
scrolling. Use only the design tokens above.

- [ ] **Step 6: Verify and commit**

```bash
npx vitest run test/dashboard-render.test.js
npm run lint
git add src/public/dashboard test/dashboard-render.test.js
git commit -m "feat: add dashboard shell and design system"
```

---

### Task 5: Implement The Allowlisted Wix Bridge

**Files:**
- Create: `src/public/dashboard-bridge.js`
- Create: `test/dashboard-bridge.test.js`
- Modify: `vitest.config.js`

- [ ] **Step 1: Write failing bridge tests**

```js
import { describe, expect, test, vi } from 'vitest';
import { createDashboardDispatcher } from '../src/public/dashboard-bridge.js';

test('dispatches only registered actions', async () => {
  const list = vi.fn(async () => ({ initiatives: [] }));
  const dispatch = createDashboardDispatcher({
    'initiatives.list': list,
  });
  await expect(dispatch({
    channel: 'asrs-dashboard',
    version: 1,
    requestId: 'req-1',
    action: 'initiatives.list',
    payload: {},
  })).resolves.toMatchObject({ ok: true, requestId: 'req-1' });
  expect(list).toHaveBeenCalledWith({});
});

test('rejects unknown actions', async () => {
  const dispatch = createDashboardDispatcher({});
  await expect(dispatch({
    channel: 'asrs-dashboard',
    version: 1,
    requestId: 'req-2',
    action: 'backend.anything',
    payload: {},
  })).resolves.toMatchObject({
    ok: false,
    error: { code: 'UNKNOWN_ACTION' },
  });
});

test('normalizes permission failures', async () => {
  const dispatch = createDashboardDispatcher({
    'users.list': async () => {
      throw new Error('Forbidden: users.manage');
    },
  });
  const result = await dispatch({
    channel: 'asrs-dashboard',
    version: 1,
    requestId: 'req-3',
    action: 'users.list',
    payload: {},
  });
  expect(result.error.code).toBe('FORBIDDEN');
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-bridge.test.js
```

- [ ] **Step 3: Implement dependency-injected dispatch**

```js
import {
  createFailure,
  createSuccess,
  parseRequest,
} from 'public/dashboard-protocol';

function errorCode(error) {
  if (error?.code) return error.code;
  if (String(error?.message || '').startsWith('Forbidden:')) return 'FORBIDDEN';
  if (/not found/i.test(error?.message || '')) return 'NOT_FOUND';
  return 'INTERNAL_ERROR';
}

function publicMessage(error, code) {
  if (code === 'FORBIDDEN') return 'You do not have permission to perform this action.';
  if (code === 'NOT_FOUND') return error.message;
  if (code === 'INVALID_REQUEST' || code === 'PAYLOAD_TOO_LARGE') return code;
  return 'The dashboard request failed.';
}

export function createDashboardDispatcher(actions) {
  return async function dispatch(rawRequest) {
    let request;
    try {
      request = parseRequest(rawRequest);
    } catch (error) {
      return createFailure(rawRequest?.requestId || '', error.message, error.message);
    }
    const handler = actions[request.action];
    if (!handler) {
      return createFailure(request.requestId, 'UNKNOWN_ACTION', 'Unknown dashboard action.');
    }
    try {
      return createSuccess(request.requestId, await handler(request.payload));
    } catch (error) {
      const code = errorCode(error);
      return createFailure(request.requestId, code, publicMessage(error, code));
    }
  };
}

export function installDashboardBridge(htmlComponent, actions) {
  const dispatch = createDashboardDispatcher(actions);
  htmlComponent.onMessage(async (event) => {
    htmlComponent.postMessage(await dispatch(event.data));
  });
}
```

- [ ] **Step 4: Add the complete action registry**

Export `createDashboardActions(navigation = {})` from `dashboard-bridge.js`.
Import the existing modules and map fixed action strings. The navigation
callbacks are supplied by Wix page code and remain inside the same allowlist:

```js
export function createDashboardActions({
  openAccount = async () => undefined,
  logout = async () => undefined,
  goHome = () => undefined,
} = {}) {
  return {
  'access.get': () => getCurrentAccess(),
  'notifications.list': () => getNotifications(),
  'account.open': () => openAccount(),
  'auth.logout': () => logout(),
  'site.home': () => goHome(),
  'initiatives.list': () => listInitiatives(),
  'initiatives.get': ({ id }) => getInitiative(id),
  'initiatives.create': (payload) => createInitiative(payload),
  'initiatives.update': ({ id, body }) => updateInitiative(id, body),
  'initiatives.delete': ({ id }) => deleteInitiative(id),
  'initiativeMembers.list': ({ id }) => getInitiativeMembers(id),
  'initiativeMembers.add': ({ id, body }) => addInitiativeMember(id, body),
  'initiativeMembers.remove': ({ id, memberId }) => removeInitiativeMember(id, memberId),
  'reports.public': () => listPublishedReports(),
  'reports.list': (payload) => listReports(payload),
  'reports.get': ({ id }) => getReport(id),
  'reports.create': (payload) => createReport(payload),
  'reports.update': ({ id, body }) => updateReport({ ...body, id }),
  'reports.delete': ({ id }) => deleteReport(id),
  'reports.reorder': ({ order }) => reorderReports(order),
  'reports.ai.get': ({ id }) => getReportAiInsights(id),
  'reports.ai.generate': (payload) => generateReportAiInsights(payload),
  'surveys.list': ({ surveyId }) => listSurveys(surveyId),
  'surveys.delete': ({ id }) => deleteSurvey(id),
  'templates.list': () => listTemplates(),
  'templates.get': ({ id }) => getTemplate(id),
  'templates.create': (payload) => createTemplate(payload),
  'templates.update': ({ id, body }) => updateTemplate(id, body),
  'templates.delete': ({ id }) => deleteTemplateById(id),
  'distributions.list': () => listDistributions(),
  'distributions.create': (payload) => createDistribution(payload),
  'qr.list': ({ scope }) => listQrCodes(scope),
  'qr.create': (payload) => generateQrCode(payload),
  'qr.stats': ({ key }) => getQrScanStats(key),
  'qr.download': (payload) => getQrDownload(payload),
  'qr.update': ({ id, patch }) => updateQrCode(id, patch),
  'qr.delete': ({ id }) => deleteQrCode(id),
  'goals.list': ({ initiativeId }) => listGoals(initiativeId),
  'goals.initiatives': () => listGoalInitiatives(),
  'goals.create': (payload) => createGoal(payload),
  'goals.update': (payload) => updateGoal(payload),
  'goals.delete': ({ goalId }) => deleteGoal(goalId),
  'goals.history': ({ initiativeId }) => getGoalHistory(initiativeId),
  'categories.list': () => listCategories(),
  'categories.create': (payload) => createCategory(payload),
  'categories.get': ({ id }) => getCategory(id),
  'categories.update': ({ id, body }) => updateCategory(id, body),
  'categories.delete': ({ id }) => deleteCategory(id),
  'categories.reassign': ({ id, targetId }) =>
    reassignCategory(id, { reassign_to_category_id: targetId }),
  'budgets.performance': (payload) => getBudgetPerformance(payload),
  'budgets.drilldown': ({ initiativeId }) => getBudgetDrilldown(initiativeId),
  'budgets.list': (payload) => listBudgets(payload),
  'budgets.history': ({ id }) => getBudgetHistory(id),
  'budgets.create': (payload) => createBudget(payload),
  'budgets.update': (payload) => updateBudget(payload),
  'budgets.delete': ({ id }) => deleteBudget(id),
  'users.list': () => listUsers(),
  'users.create': (payload) => createUser(payload),
  'users.updateRole': (payload) => updateUserRole(payload),
  'users.delete': ({ legacyId }) => deleteUser(legacyId),
  'roles.list': () => listRoles(),
  'roles.create': (payload) => createRole(payload),
  'roles.update': (payload) => updateRole(payload),
  'roles.delete': ({ role }) => deleteRole(role),
  'audit.search': (payload) => searchAuditLog(payload),
  'conflicts.list': (payload) => listConflicts(payload),
  'conflicts.resolve': (payload) => resolveConflict(payload),
  'conflicts.update': (payload) => updateConflict(payload),
  'conflicts.delete': ({ id }) => deleteConflict({ conflictLegacyId: id }),
  'import.schemas': () => getImportSchemas(),
  'import.preview': (payload) => previewImport(payload),
  'import.execute': (payload) => executeImport(payload),
  'import.batch': ({ files, importOrder }) =>
    executeBatchImport(files, importOrder),
  'profile.get': () => getMyProfile(),
  'profile.update': (payload) => updateMyProfile(payload),
  'profile.delete': () => deleteMyProfile(),
  };
}
```

The adapters above match the current `.jsw` exports. Keep UI-only report
deletion notes local to the confirmation dialog because `deleteReport(id)`
does not persist a reason.

- [ ] **Step 5: Verify and commit**

```bash
npx vitest run test/dashboard-bridge.test.js
npm run lint
git add src/public/dashboard-bridge.js test/dashboard-bridge.test.js vitest.config.js
git commit -m "feat: add allowlisted Wix dashboard bridge"
```

---

### Task 6: Build The Dashboard Embed Artifact

**Files:**
- Create: `src/public/dashboard/app.js`
- Create: `tools/build-dashboard-embed.mjs`
- Create: `src/public/dashboard-embed.html`
- Modify: `package.json`

- [ ] **Step 1: Add a build smoke test**

Add to `test/dashboard-render.test.js`:

```js
import { readFile } from 'node:fs/promises';

test('generated embed is self-contained', async () => {
  const html = await readFile(
    new URL('../src/public/dashboard-embed.html', import.meta.url),
    'utf8',
  );
  expect(html).toContain('<style>');
  expect(html).toContain('asrs-dashboard');
  expect(html).not.toMatch(/<script[^>]+src=/);
  expect(html).not.toMatch(/<link[^>]+href=/);
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-render.test.js
```

- [ ] **Step 3: Implement the dashboard client bootstrap**

`app.js` must:

```js
import { createRequest } from '../dashboard-protocol.js';
import { visibleNavigation } from './navigation.js';
import { createDashboardState } from './state.js';
import { renderShell } from './shell.js';

const pending = new Map();
const state = createDashboardState();

function request(action, payload = {}) {
  const message = createRequest(action, payload);
  return new Promise((resolve, reject) => {
    pending.set(message.requestId, { resolve, reject });
    window.parent.postMessage(message, '*');
  });
}

window.addEventListener('message', (event) => {
  const response = event.data;
  if (response?.channel !== 'asrs-dashboard' || !pending.has(response.requestId)) return;
  const handlers = pending.get(response.requestId);
  pending.delete(response.requestId);
  if (response.ok) handlers.resolve(response.data);
  else handlers.reject(response.error);
});

async function start() {
  const access = await request('access.get');
  const root = document.querySelector('#app');
  root.innerHTML = renderShell({
    navigation: visibleNavigation(access.permissions),
    activeModule: 'dashboard',
    access,
  });
  // Bind delegated click, submit, input, menu, modal, and retry handlers here.
  await activateModule('dashboard');
}

start().catch(renderFatalError);
```

Implement `activateModule()` with lazy module loaders held in a fixed object.

- [ ] **Step 4: Implement deterministic embed generation**

`tools/build-dashboard-embed.mjs` reads CSS and JavaScript source, resolves the
small local import graph, and writes one document:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>/* inlined styles.css */</style>
</head>
<body>
  <div id="app" class="app" aria-live="polite"></div>
  <script type="module">/* bundled dashboard modules */</script>
</body>
</html>
```

Do not fetch code from a CDN and do not interpolate environment values.

- [ ] **Step 5: Add scripts and generate**

Add:

```json
"build:dashboard": "node tools/build-dashboard-embed.mjs",
"check:dashboard": "npm run build:dashboard && git diff --exit-code -- src/public/dashboard-embed.html"
```

Run:

```bash
npm run build:dashboard
npx vitest run test/dashboard-render.test.js
```

- [ ] **Step 6: Commit**

```bash
git add package.json tools/build-dashboard-embed.mjs src/public/dashboard src/public/dashboard-embed.html test/dashboard-render.test.js
git commit -m "feat: build self-contained Wix dashboard embed"
```

---

### Task 7: Implement Dashboard And Notifications

**Files:**
- Create: `src/public/dashboard/modules/dashboard.js`
- Create: `test/dashboard-modules.test.js`

- [ ] **Step 1: Write failing dashboard view-model tests**

```js
import { dashboardViewModel } from '../src/public/dashboard/modules/dashboard.js';

test('computes dashboard metrics and recent initiatives', () => {
  const model = dashboardViewModel({
    initiatives: [
      { id: 1, name: 'Active', status: 'Active', participant_count: 4 },
      { id: 2, name: 'Draft', status: 'Draft', participant_count: 0 },
    ],
    reports: [{ id: 1, status: 'published' }],
    surveys: [{ id: 1 }, { id: 2 }],
    notifications: [{ id: 'report-1' }],
  });
  expect(model.metrics).toEqual({
    activeInitiatives: 1,
    surveysCollected: 2,
    reportsPublished: 1,
    totalInitiatives: 2,
  });
  expect(model.recentInitiatives[0].name).toBe('Active');
});
```

- [ ] **Step 2: Verify RED, implement, verify GREEN**

The module loads in parallel:

```js
const [initiativeData, reportData, surveyData, notificationData] =
  await Promise.all([
    api.request('initiatives.list'),
    api.request('reports.list', {}),
    api.request('surveys.list', {}),
    api.request('notifications.list'),
  ]);
```

For callers lacking staff reads, catch `FORBIDDEN` per request and use public
reports plus zeroed private metrics rather than failing the whole dashboard.

- [ ] **Step 3: Render original dashboard patterns**

Render:

- greeting and date;
- permission-filtered quick actions;
- four metric cards;
- recent initiatives table;
- notification drawer.

Use event delegation with `data-action` and `data-module`; do not use inline
JavaScript built from record values.

- [ ] **Step 4: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/dashboard.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: implement Wix dashboard overview"
```

---

### Task 8: Implement Initiatives And Categories

**Files:**
- Create: `src/public/dashboard/modules/initiatives.js`
- Create: `src/public/dashboard/modules/categories.js`
- Modify: `test/dashboard-modules.test.js`

- [ ] **Step 1: Add failing view-model tests**

Cover:

- active/draft/archive counts;
- search and status filtering;
- category name display;
- edit form hydration;
- required initiative name;
- delete confirmation payload;
- category reassignment target validation.

Example:

```js
test('initiative form requires a name', () => {
  expect(validateInitiativeForm({ name: '   ' })).toEqual({
    name: 'Initiative name is required.',
  });
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-modules.test.js
```

- [ ] **Step 3: Implement initiatives**

Use these actions:

```text
initiatives.list
initiatives.get
initiatives.create
initiatives.update
initiatives.delete
initiativeMembers.list
initiativeMembers.add
initiativeMembers.remove
```

Render:

- three metric cards;
- initiatives table with Manage/Edit/Delete;
- create/edit form for name, category, description, attributes, questions,
  status, and public visibility;
- members, participants, and submissions tabs in Manage;
- confirmation dialog before deletion.

- [ ] **Step 4: Implement categories**

Use:

```text
categories.list
categories.create
categories.get
categories.update
categories.delete
categories.reassign
```

Prevent deletion when linked initiatives require reassignment. Display the
backend error without exposing raw collection details.

- [ ] **Step 5: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/initiatives.js src/public/dashboard/modules/categories.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: add initiative and category dashboard workflows"
```

---

### Task 9: Implement Reports

**Files:**
- Create: `src/public/dashboard/modules/reports.js`
- Modify: `test/dashboard-modules.test.js`

- [ ] **Step 1: Add failing report workflow tests**

Test:

- published/management filtering;
- search, status, initiative, and date filters;
- three-step wizard state;
- trend configuration validation;
- status updates;
- reorder payload;
- comparison selection maximum;
- snapshot normalization using `normalizeSnapshot()`.

Example:

```js
test('report wizard requires initiative and report name', () => {
  expect(validateReportConfiguration({ initiativeId: '', name: '' })).toEqual({
    initiativeId: 'Select an initiative.',
    name: 'Report name is required.',
  });
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-modules.test.js
```

- [ ] **Step 3: Implement report screens**

Use:

```text
reports.public
reports.list
reports.get
reports.create
reports.update
reports.delete
reports.reorder
reports.ai.get
reports.ai.generate
```

Render:

- Published Reports and Management tabs;
- report viewer with summary, charts, table, trends, and explainability;
- management table and bulk comparison;
- create wizard: Configuration, Trends, Preview & Generate;
- edit modal;
- delete reason dialog;
- AI insight status and retry.

Charts may use CSS bars and tables initially. Do not add a charting dependency
unless the original chart types cannot be represented accurately.

- [ ] **Step 4: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/reports.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: add Wix report management dashboard"
```

---

### Task 10: Implement Surveys, Form Builder, Distribution, And QR

**Files:**
- Create: `src/public/dashboard/modules/surveys.js`
- Modify: `test/dashboard-modules.test.js`

- [ ] **Step 1: Add failing survey workflow tests**

Cover:

- template/submission/QR tab state;
- question type creation;
- required built-in questions;
- option editing;
- template payload serialization;
- distribution date and email validation;
- QR create/download/status/delete payloads.

Example:

```js
test('distribution rejects an end date before the start date', () => {
  expect(validateDistribution({
    templateId: 1,
    title: 'Spring',
    startDate: '2026-06-10',
    endDate: '2026-06-01',
    recipientEmails: ['student@example.org'],
  })).toMatchObject({
    endDate: 'End date must be on or after the start date.',
  });
});
```

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-modules.test.js
```

- [ ] **Step 3: Implement survey management**

Use:

```text
surveys.list
surveys.delete
templates.list
templates.get
templates.create
templates.update
templates.delete
distributions.list
distributions.create
qr.list
qr.create
qr.stats
qr.download
qr.update
qr.delete
```

The form builder reproduces:

- required-information section;
- custom-question canvas;
- form settings panel;
- question-type palette;
- preview and save;
- text, number, date, boolean, select, multiselect, rating, email, and URL
  controls mapped to supported backend field types.

Do not implement drag-and-drop in the first version. Use Add, Move Up, Move
Down, Edit, and Remove controls; these preserve all backend functionality and
are accessible on mobile.

- [ ] **Step 4: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/surveys.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: add Wix survey and distribution dashboard"
```

---

### Task 11: Implement Goals, Progress, Budgets, And Conflicts

**Files:**
- Create: `src/public/dashboard/modules/goals.js`
- Create: `src/public/dashboard/modules/budgets.js`
- Create: `src/public/dashboard/modules/conflicts.js`
- Modify: `test/dashboard-modules.test.js`

- [ ] **Step 1: Add failing analytics tests**

Test:

- goal score display and validation;
- initiative selection;
- progress-history series shaping;
- budget totals and remaining values;
- fiscal-year filtering;
- conflict resolution payloads and status.

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-modules.test.js
```

- [ ] **Step 3: Implement goals and progress**

Use:

```text
goals.initiatives
goals.list
goals.create
goals.update
goals.delete
goals.history
```

Render initiative cards, goal CRUD form, weighted score summary, and progress
history. Preserve optimistic update timestamps in update payloads.

- [ ] **Step 4: Implement budgets**

Use:

```text
budgets.performance
budgets.drilldown
budgets.list
budgets.history
budgets.create
budgets.update
budgets.delete
```

Render allocation/spend/remaining metrics, budget CRUD, and history modal.

- [ ] **Step 5: Implement conflicts**

Use:

```text
conflicts.list
conflicts.resolve
conflicts.update
conflicts.delete
```

Render proposed patch and server snapshot side by side. Require explicit Apply
or Reject confirmation.

- [ ] **Step 6: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/goals.js src/public/dashboard/modules/budgets.js src/public/dashboard/modules/conflicts.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: add performance and conflict dashboard modules"
```

---

### Task 12: Implement Users, Roles, Audit, Import, And Profile

**Files:**
- Create: `src/public/dashboard/modules/users.js`
- Create: `src/public/dashboard/modules/audit.js`
- Create: `src/public/dashboard/modules/import.js`
- Create: `src/public/dashboard/modules/profile.js`
- Modify: `test/dashboard-modules.test.js`

- [ ] **Step 1: Add failing administration tests**

Test:

- user search and role filtering;
- self-delete disabled;
- last-admin/backend errors displayed;
- role permission selection;
- audit query serialization;
- import file/type inference and preview state;
- profile validation and Wix account-action intent.

- [ ] **Step 2: Verify RED**

```bash
npx vitest run test/dashboard-modules.test.js
```

- [ ] **Step 3: Implement users and roles**

Use:

```text
users.list
users.create
users.updateRole
users.delete
roles.list
roles.create
roles.update
roles.delete
```

Do not request or display passwords. User creation explains that Wix Members
controls invitation and credential setup.

- [ ] **Step 4: Implement audit**

Use `audit.search`. Render filters, pagination metadata, reason, actor, target,
timestamp, and expandable JSON payload using escaped `<pre>` text.

- [ ] **Step 5: Implement import**

Use:

```text
import.schemas
import.preview
import.execute
import.batch
```

Read selected `.csv` and `.json` files with `FileReader`. Reject files larger
than the protocol limit before posting. Reproduce Upload, Review, Result
steps and conflict modes.

- [ ] **Step 6: Implement profile**

Use:

```text
profile.get
profile.update
profile.delete
```

Provide application-profile fields. Send `account.open` and `auth.logout`
bridge actions for Wix-native credential/account UI and logout.

- [ ] **Step 7: Verify and commit**

```bash
npx vitest run test/dashboard-modules.test.js
npm run build:dashboard
npm test
npm run lint
git add src/public/dashboard/modules/users.js src/public/dashboard/modules/audit.js src/public/dashboard/modules/import.js src/public/dashboard/modules/profile.js test/dashboard-modules.test.js src/public/dashboard-embed.html
git commit -m "feat: add administration dashboard modules"
```

---

### Task 13: Create The Wix Editor Page And Connect Page Code

**Files:**
- Create through Wix Editor: **ASRS Dashboard** page at `/dashboard`
- Create through Wix Editor: HTML Component `#dashboardApp`
- Create after sync: generated `src/pages/<dashboard-name>.<page-id>.js`
- Create: `docs/operations/wix-dashboard-editor-setup.md`

- [ ] **Step 1: Document the exact Editor process**

The setup document must contain:

```text
1. Open Wix Editor for site cca91433-95f1-4f32-a60f-b5f6857edcf6.
2. Add page "ASRS Dashboard" with URL /dashboard.
3. Set Permissions -> Members Only.
4. Hide the public site header/footer on this page if the Editor supports it.
5. Add Embed Code -> Embed HTML.
6. Set element ID to dashboardApp.
7. Stretch to full viewport width and at least 900px height.
8. Paste the complete contents of src/public/dashboard-embed.html.
9. Save, then synchronize Editor changes to the repository.
```

- [ ] **Step 2: Synchronize and identify the generated page file**

Use Wix Editor's **Sync with Git / Update from Editor** workflow. After the
Editor sync completes locally, run:

```bash
rg -l "dashboardApp" src/pages
```

Expected: exactly one dashboard page code file.

- [ ] **Step 3: Add the page bridge**

The generated page code must be:

```js
import wixLocationFrontend from 'wix-location-frontend';
import { authentication } from 'wix-members-frontend';
import {
  createDashboardActions,
  installDashboardBridge,
} from 'public/dashboard-bridge';

$w.onReady(function () {
  const component = $w('#dashboardApp');
  installDashboardBridge(component, createDashboardActions({
    openAccount: async () => authentication.promptLogin(),
    logout: async () => {
      await authentication.logout();
      wixLocationFrontend.to('/');
    },
    goHome: () => wixLocationFrontend.to('/'),
  }));
});
```

If the installed Wix frontend API exposes different account-dialog methods,
use the official typed API generated by `wix sync-types`; do not invent a
browser redirect.

- [ ] **Step 4: Add page-code lint/build verification**

```bash
npm run lint
npm run build:dashboard
npx wix preview --source local
```

- [ ] **Step 5: Commit**

```bash
git add src/pages docs/operations/wix-dashboard-editor-setup.md
git commit -m "feat: connect members-only Wix dashboard page"
```

---

### Task 14: Add Browser Contract Coverage

**Files:**
- Create: `tools/dashboard-smoke.mjs`
- Modify: `package.json`
- Modify: `docs/operations/wix-release-checklist.md`

- [ ] **Step 1: Implement a local embed smoke server**

`tools/dashboard-smoke.mjs` serves `dashboard-embed.html` and injects a mock
parent bridge that returns deterministic fixtures for all read actions. It
must not contain live Wix data or credentials.

- [ ] **Step 2: Add smoke command**

```json
"smoke:dashboard": "node tools/dashboard-smoke.mjs"
```

- [ ] **Step 3: Verify desktop and mobile with agent-browser**

Run the smoke server, then:

```bash
agent-browser open http://localhost:<printed-port>
agent-browser set viewport 1440 1000
agent-browser screenshot --full /tmp/asrs-dashboard-desktop.png
agent-browser errors
agent-browser set viewport 390 844
agent-browser screenshot --full /tmp/asrs-dashboard-mobile.png
agent-browser errors
```

Expected:

- all permitted navigation items render;
- sidebar becomes a drawer on mobile;
- no page exceptions;
- metric cards, forms, and tables remain usable.

- [ ] **Step 4: Verify Wix preview**

Open the Wix preview `/dashboard` route as:

- signed out: Wix member gate appears;
- public member: Dashboard and Profile only;
- staff member: permitted operations modules;
- admin member: all modules.

Record sanitized results in the release checklist.

- [ ] **Step 5: Commit**

```bash
git add tools/dashboard-smoke.mjs package.json docs/operations/wix-release-checklist.md
git commit -m "test: add dashboard browser smoke coverage"
```

---

### Task 15: Final Verification And Release Boundary

**Files:**
- Modify: `docs/operations/wix-release-checklist.md`

- [ ] **Step 1: Run complete local verification**

```bash
npm run build:dashboard
npm test
npm run lint
npm audit --omit=dev
git diff --check
git status --short
```

Expected:

- generated embed matches source;
- all tests pass;
- lint passes;
- zero production vulnerabilities;
- no unintended files.

- [ ] **Step 2: Run Wix preview**

```bash
npx wix preview --source local
```

Verify dashboard initialization and each module's primary read path. Use only
sandbox/test records for mutation checks.

- [ ] **Step 3: Run role and mutation matrix**

For public, staff, and admin:

- verify visible navigation;
- verify hidden modules also fail if called directly without permission;
- create/update/delete a temporary initiative;
- create/update/delete a temporary report;
- create/delete a temporary survey template;
- verify audit rows;
- verify temporary records are removed.

- [ ] **Step 4: Record remaining manual gates**

The checklist must state:

- `LegacyIdCounters` and `LegacyIdLocks` exist and are backend-only;
- `OPENAI_API_KEY` exists in Wix Secrets Manager if AI is enabled;
- dashboard embed pasted from the current generated artifact;
- dashboard page is members-only;
- no live repair or publish occurred without approval.

- [ ] **Step 5: Commit verification record**

```bash
git add docs/operations/wix-release-checklist.md
git commit -m "docs: record Wix dashboard verification"
```

- [ ] **Step 6: Stop before production publication**

Do not publish, push to `main`, modify live CMS data, or apply live repairs
without explicit user approval after preview signoff.

---

## Completion Criteria

- The Wix site has one members-only `/dashboard` page.
- The dashboard visually matches the original Next.js operations console.
- Every stabilized backend domain has a corresponding dashboard module.
- Navigation is permission-aware and backend authorization remains enforced.
- The dashboard HTML artifact is reproducibly generated from repository code.
- Desktop and mobile smoke tests report no application errors.
- Public website pages and Visual Data remain separate and functional.
- Wix preview passes the public/staff/admin role matrix.
- Production remains unpublished until explicit approval.
