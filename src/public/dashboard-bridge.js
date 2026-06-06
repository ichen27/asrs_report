import { getCurrentAccess } from 'backend/asrs.jsw';
import {
  createCategory,
  createRole,
  createUser,
  deleteMyProfile,
  deleteRole,
  deleteUser,
  getMyProfile,
  listCategories,
  listRoles,
  listUsers,
  searchAuditLog,
  updateMyProfile,
  updateRole,
  updateUserRole,
} from 'backend/admin.jsw';
import {
  createBudget,
  deleteBudget,
  getBudgetDrilldown,
  getBudgetHistory,
  getBudgetPerformance,
  listBudgets,
  updateBudget,
} from 'backend/budgets.jsw';
import {
  deleteCategory,
  getCategory,
  reassignCategory,
  updateCategory,
} from 'backend/categoriesAdmin.jsw';
import {
  deleteConflict,
  listConflicts,
  resolveConflict,
  updateConflict,
} from 'backend/conflicts.jsw';
import {
  executeBatchImport,
  executeImport,
  getImportSchemas,
  previewImport,
} from 'backend/importData.jsw';
import {
  addInitiativeMember,
  createInitiative,
  deleteInitiative,
  getInitiative,
  getInitiativeMembers,
  listInitiatives,
  removeInitiativeMember,
  updateInitiative,
} from 'backend/initiativesAdmin.jsw';
import {
  createGoal,
  deleteGoal,
  getGoalHistory,
  listGoalInitiatives,
  listGoals,
  updateGoal,
} from 'backend/goals.jsw';
import {
  deleteQrCode,
  generateQrCode,
  getNotifications,
  getQrDownload,
  getQrScanStats,
  listQrCodes,
  updateQrCode,
} from 'backend/qr.jsw';
import { listPublishedReports } from 'backend/reports.jsw';
import {
  createReport,
  deleteReport,
  generateReportAiInsights,
  getReport,
  getReportAiInsights,
  listReports,
  reorderReports,
  updateReport,
} from 'backend/reportsAdmin.jsw';
import {
  createDistribution,
  createTemplate,
  deleteSurvey,
  deleteTemplateById,
  getTemplate,
  listDistributions,
  listSurveys,
  listTemplates,
  updateTemplate,
} from 'backend/surveys.jsw';
import {
  createFailure,
  createSuccess,
  parseRequest,
} from 'public/dashboard-protocol';

function errorCode(error) {
  if (error?.code) {
    return String(error.code);
  }
  if (String(error?.message || '').startsWith('Forbidden:')) {
    return 'FORBIDDEN';
  }
  if (/not found/i.test(error?.message || '')) {
    return 'NOT_FOUND';
  }
  return 'INTERNAL_ERROR';
}

function publicMessage(error, code) {
  if (code === 'FORBIDDEN') {
    return 'You do not have permission to perform this action.';
  }
  if (code === 'NOT_FOUND') {
    return String(error.message);
  }
  if (code === 'INVALID_REQUEST' || code === 'PAYLOAD_TOO_LARGE') {
    return code;
  }
  return 'The dashboard request failed.';
}

function requestIdForFailure(rawRequest) {
  return typeof rawRequest?.requestId === 'string' ? rawRequest.requestId : '';
}

export function createDashboardDispatcher(actions = {}) {
  return async function dispatch(rawRequest) {
    let request;
    try {
      request = parseRequest(rawRequest);
    } catch (error) {
      return createFailure(requestIdForFailure(rawRequest), error.message, error.message);
    }

    const handler = Object.hasOwn(actions, request.action)
      ? actions[request.action]
      : undefined;
    if (typeof handler !== 'function') {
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
    'import.batch': ({ files, importOrder }) => executeBatchImport(files, importOrder),
    'profile.get': () => getMyProfile(),
    'profile.update': (payload) => updateMyProfile(payload),
    'profile.delete': () => deleteMyProfile(),
  };
}
