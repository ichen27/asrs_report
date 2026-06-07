import { describe, expect, test } from 'vitest';
import { mergeForUpdate } from '../src/backend/data-write.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';

describe('mocked Wix update semantics', () => {
  test('update replaces fields omitted from the supplied item', async () => {
    const db = createWixDataMock({
      Forms: [{
        _id: 'form-1',
        legacyId: 7,
        formName: 'Survey',
        description: 'Keep',
        isPublished: true,
      }],
    });

    await db.update('Forms', { _id: 'form-1', isPublished: false });

    expect(db.items('Forms')).toEqual([
      { _id: 'form-1', isPublished: false },
    ]);
  });
});

describe('mergeForUpdate', () => {
  test('preserves fields omitted from a patch', () => {
    const existing = {
      _id: 'distribution-1',
      title: 'Spring Survey',
      recipientEmails: ['staff@example.org'],
      status: 'pending',
    };

    expect(mergeForUpdate(existing, { status: 'active' })).toEqual({
      _id: 'distribution-1',
      title: 'Spring Survey',
      recipientEmails: ['staff@example.org'],
      status: 'active',
    });
  });

  test('requires an existing Wix item', () => {
    expect(() => mergeForUpdate(null, { status: 'active' }))
      .toThrow('Existing Wix item is required');
  });
});
