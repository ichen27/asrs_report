import { describe, expect, test } from 'vitest';
import { auditDataset, repairDataset } from '../tools/lib/wix-data-audit.mjs';

describe('Wix data audit tooling', () => {
  test('reports duplicate IDs, orphans, plaintext keys, and unknown permissions', () => {
    const dataset = {
      Forms: [
        { _id: 'form-1', legacyId: 1 },
        { _id: 'form-2', legacyId: 1, formName: 'Duplicate' },
      ],
      FormFields: [{ _id: 'ff-1', formLegacyId: 999, fieldLegacyId: 20 }],
      Fields: [],
      AppSettings: [{ _id: 'settings-1', openAiApiKey: 'sk-plaintext' }],
      RolePermissions: [{ _id: 'rp-1', permissionKey: 'unknown.permission' }],
    };

    const report = auditDataset(dataset);

    expect(report.summary.duplicateLegacyIds).toBe(1);
    expect(report.summary.orphans).toBe(2);
    expect(report.summary.plaintextSecrets).toBe(1);
    expect(report.summary.unknownPermissions).toBe(1);
    expect(report.summary.missingRequiredFields).toBeGreaterThan(0);
  });

  test('repairs only selected issue classes and seeds counters', () => {
    const dataset = {
      Forms: [{ _id: 'form-1', legacyId: 10, formName: 'Survey' }],
      FormFields: [{ _id: 'ff-1', legacyId: 11, formLegacyId: 999, fieldLegacyId: 20 }],
      Fields: [{ _id: 'field-1', legacyId: 20 }],
      AppSettings: [{ _id: 'settings-1', openAiApiKey: 'sk-plaintext', other: true }],
    };

    const repaired = repairDataset(dataset, {
      repairOrphans: true,
      seedCounters: true,
      removePlaintextSecrets: true,
    });

    expect(repaired.dataset.FormFields).toHaveLength(0);
    expect(repaired.dataset.AppSettings[0]).toEqual({ _id: 'settings-1', other: true });
    expect(repaired.dataset.LegacyIdCounters).toEqual(expect.arrayContaining([
      expect.objectContaining({ _id: 'counter:Forms', nextValue: 11 }),
      expect.objectContaining({ _id: 'counter:Fields', nextValue: 21 }),
    ]));
  });
});
