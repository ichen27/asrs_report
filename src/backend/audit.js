import wixData from 'wix-data';
import { allocateLegacyId } from 'backend/legacy-id';

export async function logAudit(entry) {
  return wixData.insert('AuditLog', {
    legacyId: await allocateLegacyId('AuditLog'),
    event: entry.event,
    userEmail: entry.userEmail || null,
    targetType: entry.targetType || null,
    targetId: entry.targetId == null ? null : String(entry.targetId),
    reasonType: entry.reasonType || null,
    reasonText: entry.reasonText || null,
    payload: entry.payload || null,
    createdAt: new Date().toISOString(),
  }, { suppressAuth: true });
}
