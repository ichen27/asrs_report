import { beforeEach, describe, expect, test } from 'vitest';
import { setWixDataMock } from './helpers/wix-data-module.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';
import { setCurrentMember } from './helpers/wix-members-backend-module.js';

let wixData;

beforeEach(() => {
  wixData = createWixDataMock({
    UserProfiles: [{
      _id: 'profile-1',
      legacyId: 1,
      memberId: 'member-1',
      email: 'admin@example.org',
      role: 'admin',
    }],
    RolePermissions: [{
      _id: 'role-perm-1',
      role: 'admin',
      permissionKey: 'initiatives.manage',
    }],
    Initiatives: [],
    AuditLog: [],
  });
  setWixDataMock(wixData);
  setCurrentMember({ _id: 'member-1', loginEmail: 'admin@example.org' });
});

describe('initiative administration', () => {
  test('creates an initiative and its audit record', async () => {
    const { createInitiative } = await import('../src/backend/initiativesAdmin.jsw');

    const result = await createInitiative({
      name: 'STEM',
      description: 'Program',
    });

    expect(result.success).toBe(true);
    expect(wixData.items('Initiatives')).toHaveLength(1);
    expect(wixData.items('AuditLog')[0]).toMatchObject({
      event: 'initiative.created',
      userEmail: 'admin@example.org',
      targetType: 'initiative',
    });
  });

  test('preserves migrated report fields when updating an initiative', async () => {
    wixData.reset({
      UserProfiles: [{
        _id: 'profile-1',
        legacyId: 1,
        memberId: 'member-1',
        email: 'admin@example.org',
        role: 'admin',
      }],
      RolePermissions: [{
        _id: 'role-perm-1',
        role: 'admin',
        permissionKey: 'initiatives.manage',
      }],
      Initiatives: [{
        _id: 'initiative-1',
        legacyId: 4,
        initiativeName: 'Old',
        description: 'Old description',
        attributes: [],
        questions: [],
        settings: {},
        summaryJson: { totalParticipants: 20 },
        chartDataJson: { grade: [{ name: '7', value: 20 }] },
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
      AuditLog: [],
    });

    const { updateInitiative } = await import('../src/backend/initiativesAdmin.jsw');
    await updateInitiative(4, {
      name: 'Updated',
      description: 'Updated description',
    });

    expect(wixData.items('Initiatives')[0]).toMatchObject({
      summaryJson: { totalParticipants: 20 },
      chartDataJson: { grade: [{ name: '7', value: 20 }] },
    });
  });
});
