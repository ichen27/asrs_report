import wixData from 'wix-data';

async function nextAuditLegacyId() {
  const result = await wixData.query('AuditLog')
    .descending('legacyId')
    .limit(1)
    .find({ suppressAuth: true });
  const current = result.items.length ? Number(result.items[0].legacyId || 0) : 0;
  return current + 1;
}

export async function logAudit(entry) {
  return wixData.insert('AuditLog', {
    legacyId: await nextAuditLegacyId(),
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
