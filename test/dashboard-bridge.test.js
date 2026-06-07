import { describe, expect, test, vi } from 'vitest';
import { createRequest } from '../src/public/dashboard-protocol.js';

const backend = vi.hoisted(() => ({
  getCurrentAccess: vi.fn(),
  listPublishedReports: vi.fn(),
  listInitiatives: vi.fn(),
  getInitiative: vi.fn(),
  createInitiative: vi.fn(),
  updateInitiative: vi.fn(),
  deleteInitiative: vi.fn(),
  getInitiativeMembers: vi.fn(),
  addInitiativeMember: vi.fn(),
  removeInitiativeMember: vi.fn(),
  listReports: vi.fn(),
  getReport: vi.fn(),
  createReport: vi.fn(),
  updateReport: vi.fn(),
  deleteReport: vi.fn(),
  reorderReports: vi.fn(),
  getReportAiInsights: vi.fn(),
  generateReportAiInsights: vi.fn(),
  listSurveys: vi.fn(),
  deleteSurvey: vi.fn(),
  listTemplates: vi.fn(),
  getTemplate: vi.fn(),
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  deleteTemplateById: vi.fn(),
  listDistributions: vi.fn(),
  createDistribution: vi.fn(),
  listQrCodes: vi.fn(),
  generateQrCode: vi.fn(),
  getQrScanStats: vi.fn(),
  getQrDownload: vi.fn(),
  updateQrCode: vi.fn(),
  deleteQrCode: vi.fn(),
  getNotifications: vi.fn(),
  listGoals: vi.fn(),
  listGoalInitiatives: vi.fn(),
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
  getGoalHistory: vi.fn(),
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  getCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
  reassignCategory: vi.fn(),
  getBudgetPerformance: vi.fn(),
  getBudgetDrilldown: vi.fn(),
  listBudgets: vi.fn(),
  getBudgetHistory: vi.fn(),
  createBudget: vi.fn(),
  updateBudget: vi.fn(),
  deleteBudget: vi.fn(),
  listRoles: vi.fn(),
  createRole: vi.fn(),
  updateRole: vi.fn(),
  deleteRole: vi.fn(),
  searchAuditLog: vi.fn(),
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUserRole: vi.fn(),
  deleteUser: vi.fn(),
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
  deleteMyProfile: vi.fn(),
  listConflicts: vi.fn(),
  resolveConflict: vi.fn(),
  updateConflict: vi.fn(),
  deleteConflict: vi.fn(),
  getImportSchemas: vi.fn(),
  previewImport: vi.fn(),
  executeImport: vi.fn(),
  executeBatchImport: vi.fn(),
}));

vi.mock('backend/asrs.jsw', () => ({ getCurrentAccess: backend.getCurrentAccess }));
vi.mock('backend/reports.jsw', () => ({ listPublishedReports: backend.listPublishedReports }));
vi.mock('backend/initiativesAdmin.jsw', () => ({
  listInitiatives: backend.listInitiatives,
  getInitiative: backend.getInitiative,
  createInitiative: backend.createInitiative,
  updateInitiative: backend.updateInitiative,
  deleteInitiative: backend.deleteInitiative,
  getInitiativeMembers: backend.getInitiativeMembers,
  addInitiativeMember: backend.addInitiativeMember,
  removeInitiativeMember: backend.removeInitiativeMember,
}));
vi.mock('backend/reportsAdmin.jsw', () => ({
  listReports: backend.listReports,
  getReport: backend.getReport,
  createReport: backend.createReport,
  updateReport: backend.updateReport,
  deleteReport: backend.deleteReport,
  reorderReports: backend.reorderReports,
  getReportAiInsights: backend.getReportAiInsights,
  generateReportAiInsights: backend.generateReportAiInsights,
}));
vi.mock('backend/surveys.jsw', () => ({
  listSurveys: backend.listSurveys,
  deleteSurvey: backend.deleteSurvey,
  listTemplates: backend.listTemplates,
  getTemplate: backend.getTemplate,
  createTemplate: backend.createTemplate,
  updateTemplate: backend.updateTemplate,
  deleteTemplateById: backend.deleteTemplateById,
  listDistributions: backend.listDistributions,
  createDistribution: backend.createDistribution,
}));
vi.mock('backend/qr.jsw', () => ({
  listQrCodes: backend.listQrCodes,
  generateQrCode: backend.generateQrCode,
  getQrScanStats: backend.getQrScanStats,
  getQrDownload: backend.getQrDownload,
  updateQrCode: backend.updateQrCode,
  deleteQrCode: backend.deleteQrCode,
  getNotifications: backend.getNotifications,
}));
vi.mock('backend/goals.jsw', () => ({
  listGoals: backend.listGoals,
  listGoalInitiatives: backend.listGoalInitiatives,
  createGoal: backend.createGoal,
  updateGoal: backend.updateGoal,
  deleteGoal: backend.deleteGoal,
  getGoalHistory: backend.getGoalHistory,
}));
vi.mock('backend/admin.jsw', () => ({
  listCategories: backend.listCategories,
  createCategory: backend.createCategory,
  listRoles: backend.listRoles,
  createRole: backend.createRole,
  updateRole: backend.updateRole,
  deleteRole: backend.deleteRole,
  searchAuditLog: backend.searchAuditLog,
  listUsers: backend.listUsers,
  createUser: backend.createUser,
  updateUserRole: backend.updateUserRole,
  deleteUser: backend.deleteUser,
  getMyProfile: backend.getMyProfile,
  updateMyProfile: backend.updateMyProfile,
  deleteMyProfile: backend.deleteMyProfile,
}));
vi.mock('backend/categoriesAdmin.jsw', () => ({
  getCategory: backend.getCategory,
  updateCategory: backend.updateCategory,
  deleteCategory: backend.deleteCategory,
  reassignCategory: backend.reassignCategory,
}));
vi.mock('backend/budgets.jsw', () => ({
  getBudgetPerformance: backend.getBudgetPerformance,
  getBudgetDrilldown: backend.getBudgetDrilldown,
  listBudgets: backend.listBudgets,
  getBudgetHistory: backend.getBudgetHistory,
  createBudget: backend.createBudget,
  updateBudget: backend.updateBudget,
  deleteBudget: backend.deleteBudget,
}));
vi.mock('backend/conflicts.jsw', () => ({
  listConflicts: backend.listConflicts,
  resolveConflict: backend.resolveConflict,
  updateConflict: backend.updateConflict,
  deleteConflict: backend.deleteConflict,
}));
vi.mock('backend/importData.jsw', () => ({
  getImportSchemas: backend.getImportSchemas,
  previewImport: backend.previewImport,
  executeImport: backend.executeImport,
  executeBatchImport: backend.executeBatchImport,
}));

const {
  createDashboardActions,
  createDashboardDispatcher,
  installDashboardBridge,
} = await import('../src/public/dashboard-bridge.js');

function request(action, payload = {}, requestId = 'req-1') {
  return createRequest(action, payload, requestId);
}

describe('dashboard bridge dispatcher', () => {
  test('dispatches only registered actions', async () => {
    const list = vi.fn(async () => ({ initiatives: [] }));
    const dispatch = createDashboardDispatcher({
      'initiatives.list': list,
    });

    await expect(dispatch(request('initiatives.list'))).resolves.toMatchObject({
      ok: true,
      requestId: 'req-1',
      data: { initiatives: [] },
    });
    expect(list).toHaveBeenCalledWith({});
  });

  test('rejects unknown actions', async () => {
    const dispatch = createDashboardDispatcher({});

    await expect(dispatch(request('backend.anything', {}, 'req-2'))).resolves.toMatchObject({
      ok: false,
      requestId: 'req-2',
      error: { code: 'UNKNOWN_ACTION', message: 'Unknown dashboard action.' },
    });
  });

  test('does not dispatch inherited action properties', async () => {
    const inherited = vi.fn();
    const actions = Object.create({ 'users.delete': inherited });
    const dispatch = createDashboardDispatcher(actions);

    await expect(dispatch(request('users.delete', {}, 'req-inherited'))).resolves.toMatchObject({
      ok: false,
      requestId: 'req-inherited',
      error: { code: 'UNKNOWN_ACTION' },
    });
    expect(inherited).not.toHaveBeenCalled();
  });

  test('normalizes permission failures', async () => {
    const dispatch = createDashboardDispatcher({
      'users.list': async () => {
        throw new Error('Forbidden: users.manage');
      },
    });

    const result = await dispatch(request('users.list', {}, 'req-3'));

    expect(result.error.code).toBe('FORBIDDEN');
    expect(result.error.message).toBe('You do not have permission to perform this action.');
  });

  test('normalizes invalid requests and not-found errors without leaking internals', async () => {
    const dispatch = createDashboardDispatcher({
      'reports.get': async () => {
        throw new Error('Report not found');
      },
      'reports.create': async () => {
        throw new Error('database stack trace');
      },
    });

    await expect(dispatch({ action: 'reports.get' })).resolves.toMatchObject({
      ok: false,
      requestId: '',
      error: { code: 'INVALID_REQUEST', message: 'INVALID_REQUEST' },
    });
    await expect(dispatch({
      channel: 'asrs-dashboard',
      version: 1,
      requestId: { malicious: true },
      action: 'reports.get',
      payload: {},
    })).resolves.toMatchObject({
      ok: false,
      requestId: '',
      error: { code: 'INVALID_REQUEST', message: 'INVALID_REQUEST' },
    });
    await expect(dispatch(request('reports.get'))).resolves.toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Report not found' },
    });
    await expect(dispatch(request('reports.create'))).resolves.toMatchObject({
      ok: false,
      error: { code: 'INTERNAL_ERROR', message: 'The dashboard request failed.' },
    });
  });

  test('posts correlated responses from the HTML component bridge', async () => {
    const component = {
      onMessage: vi.fn(),
      postMessage: vi.fn(),
    };

    installDashboardBridge(component, {
      'profile.get': async () => ({ email: 'member@example.org' }),
    });
    const handler = component.onMessage.mock.calls[0][0];
    await handler({ data: request('profile.get', {}, 'req-4') });

    expect(component.postMessage).toHaveBeenCalledWith(expect.objectContaining({
      ok: true,
      requestId: 'req-4',
      data: { email: 'member@example.org' },
    }));
  });
});

describe('dashboard action registry', () => {
  test('exposes the expected allowlisted actions', () => {
    const actions = createDashboardActions();

    expect(Object.keys(actions).sort()).toEqual([
      'access.get',
      'account.open',
      'audit.search',
      'auth.logout',
      'budgets.create',
      'budgets.delete',
      'budgets.drilldown',
      'budgets.history',
      'budgets.list',
      'budgets.performance',
      'budgets.update',
      'categories.create',
      'categories.delete',
      'categories.get',
      'categories.list',
      'categories.reassign',
      'categories.update',
      'conflicts.delete',
      'conflicts.list',
      'conflicts.resolve',
      'conflicts.update',
      'distributions.create',
      'distributions.list',
      'goals.create',
      'goals.delete',
      'goals.history',
      'goals.initiatives',
      'goals.list',
      'goals.update',
      'import.batch',
      'import.execute',
      'import.preview',
      'import.schemas',
      'initiativeMembers.add',
      'initiativeMembers.list',
      'initiativeMembers.remove',
      'initiatives.create',
      'initiatives.delete',
      'initiatives.get',
      'initiatives.list',
      'initiatives.update',
      'notifications.list',
      'profile.delete',
      'profile.get',
      'profile.update',
      'qr.create',
      'qr.delete',
      'qr.download',
      'qr.list',
      'qr.stats',
      'qr.update',
      'reports.ai.generate',
      'reports.ai.get',
      'reports.create',
      'reports.delete',
      'reports.get',
      'reports.list',
      'reports.public',
      'reports.reorder',
      'reports.update',
      'roles.create',
      'roles.delete',
      'roles.list',
      'roles.update',
      'site.home',
      'surveys.delete',
      'surveys.list',
      'templates.create',
      'templates.delete',
      'templates.get',
      'templates.list',
      'templates.update',
      'users.create',
      'users.delete',
      'users.list',
      'users.updateRole',
    ]);
  });

  test('adapts backend signatures that differ from bridge payloads', async () => {
    const openAccount = vi.fn();
    const logout = vi.fn();
    const goHome = vi.fn();
    const actions = createDashboardActions({ openAccount, logout, goHome });

    await actions['reports.update']({ id: 12, body: { title: 'Annual' } });
    await actions['reports.delete']({ id: 13, reason: 'local confirmation only' });
    await actions['goals.delete']({ goalId: 14 });
    await actions['categories.reassign']({ id: 15, targetId: 16 });
    await actions['budgets.drilldown']({ initiativeId: 17 });
    await actions['users.list']({ ignored: true });
    await actions['users.delete']({ legacyId: 18 });
    await actions['roles.delete']({ role: 'staff' });
    await actions['conflicts.delete']({ id: 19 });
    await actions['import.batch']({ files: ['a.csv'], importOrder: ['Initiatives'] });
    await actions['account.open']();
    await actions['auth.logout']();
    await actions['site.home']();

    expect(backend.updateReport).toHaveBeenCalledWith({ title: 'Annual', id: 12 });
    expect(backend.deleteReport).toHaveBeenCalledWith(13);
    expect(backend.deleteGoal).toHaveBeenCalledWith(14);
    expect(backend.reassignCategory).toHaveBeenCalledWith(15, {
      reassign_to_category_id: 16,
    });
    expect(backend.getBudgetDrilldown).toHaveBeenCalledWith(17);
    expect(backend.listUsers).toHaveBeenCalledWith();
    expect(backend.deleteUser).toHaveBeenCalledWith(18);
    expect(backend.deleteRole).toHaveBeenCalledWith('staff');
    expect(backend.deleteConflict).toHaveBeenCalledWith({ conflictLegacyId: 19 });
    expect(backend.executeBatchImport).toHaveBeenCalledWith(['a.csv'], ['Initiatives']);
    expect(openAccount).toHaveBeenCalledWith();
    expect(logout).toHaveBeenCalledWith();
    expect(goHome).toHaveBeenCalledWith();
  });
});
