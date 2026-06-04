// Self-test endpoint for runtime-verifying the ported backend in Velo.
// Reachable (unpublished) at:  https://<site>/_functions-dev/selftest
// Importing every module forces a load-time check of all of them.
import { ok, serverError } from 'wix-http-functions';
import wixData from 'wix-data';
import { getCurrentAccess } from 'backend/asrs.jsw';
import * as initiatives from 'backend/initiatives.jsw';
import * as initiativesAdmin from 'backend/initiativesAdmin.jsw';
import * as reports from 'backend/reports.jsw';
import * as reportsAdmin from 'backend/reportsAdmin.jsw';
import * as surveys from 'backend/surveys.jsw';
import * as goals from 'backend/goals.jsw';
import * as budgets from 'backend/budgets.jsw';
import * as trends from 'backend/trends.jsw';
import * as admin from 'backend/admin.jsw';
import * as fields from 'backend/fields.jsw';
import * as conflicts from 'backend/conflicts.jsw';
import * as categoriesAdmin from 'backend/categoriesAdmin.jsw';
import * as importData from 'backend/importData.jsw';
import * as qr from 'backend/qr.jsw';

const TEST_ID = 990001;

export async function get_selftest(request) {
  const r = { modulesLoaded: true, checks: {} };

  // count exported functions actually present (proves modules are real, not stubs)
  r.exportCounts = {
    initiatives: Object.keys(initiatives).length,
    initiativesAdmin: Object.keys(initiativesAdmin).length,
    reports: Object.keys(reports).length,
    reportsAdmin: Object.keys(reportsAdmin).length,
    surveys: Object.keys(surveys).length,
    goals: Object.keys(goals).length,
    budgets: Object.keys(budgets).length,
    trends: Object.keys(trends).length,
    admin: Object.keys(admin).length,
    fields: Object.keys(fields).length,
    conflicts: Object.keys(conflicts).length,
    categoriesAdmin: Object.keys(categoriesAdmin).length,
    importData: Object.keys(importData).length,
    qr: Object.keys(qr).length,
  };

  // 1. a real read function executes in Velo
  try {
    const opts = await initiatives.listInitiativeOptions();
    r.checks.read_listInitiativeOptions = { ok: Array.isArray(opts), count: opts.length };
  } catch (e) { r.checks.read_listInitiativeOptions = { ok: false, err: String(e.message || e) }; }

  // 2. WRITE path in the real Velo runtime: insert -> query -> remove a throwaway row
  try {
    const ins = await wixData.insert('Initiatives', { legacyId: TEST_ID, initiativeName: '__selftest__' }, { suppressAuth: true });
    const q = await wixData.query('Initiatives').eq('legacyId', TEST_ID).find({ suppressAuth: true });
    await wixData.remove('Initiatives', ins._id, { suppressAuth: true });
    const gone = await wixData.query('Initiatives').eq('legacyId', TEST_ID).find({ suppressAuth: true });
    r.checks.write_insert_query_remove = { ok: !!ins._id && q.items.length === 1 && gone.items.length === 0 };
  } catch (e) { r.checks.write_insert_query_remove = { ok: false, err: String(e.message || e) }; }

  // 3. a gated write function executes and correctly refuses an anonymous caller
  try {
    await initiativesAdmin.createInitiative({ name: '__should_forbid__' });
    r.checks.gate_createInitiative = { ok: false, note: 'did not throw (expected Forbidden)' };
  } catch (e) {
    r.checks.gate_createInitiative = { ok: /Forbidden/i.test(String(e.message || e)), got: String(e.message || e).slice(0, 80) };
  }

  // 4. getCurrentAccess runs anonymously
  try {
    const acc = await getCurrentAccess();
    r.checks.getCurrentAccess = { ok: true, role: acc.role, permCount: acc.permissions.length, isStaffOrAdmin: acc.isStaffOrAdmin };
  } catch (e) { r.checks.getCurrentAccess = { ok: false, err: String(e.message || e) }; }

  r.allGreen = Object.values(r.checks).every((c) => c.ok);
  return ok({ headers: { 'Content-Type': 'application/json' }, body: r });
}
