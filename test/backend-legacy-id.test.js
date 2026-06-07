import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, test } from 'vitest';
import { setWixDataMock } from './helpers/wix-data-module.js';
import { createWixDataMock } from './helpers/wix-data-mock.js';
import { allocateLegacyId } from '../src/backend/legacy-id.js';

beforeEach(() => {
  setWixDataMock(createWixDataMock({
    Reports: [],
    LegacyIdCounters: [],
    LegacyIdLocks: [],
  }));
});

describe('legacy ID allocation', () => {
  test('allocates unique increasing IDs across concurrent callers', async () => {
    const ids = await Promise.all(
      Array.from({ length: 25 }, () => allocateLegacyId('Reports'))
    );

    expect(new Set(ids).size).toBe(25);
    expect([...ids].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 25 }, (_, index) => index + 1)
    );
  });

  test('import auditing does not use a max-plus-one allocator', async () => {
    const source = await readFile(
      new URL('../src/backend/importData.jsw', import.meta.url),
      'utf8',
    );

    expect(source).not.toMatch(/descending\(['"]legacyId['"]\).*limit\(1\)/s);
  });
});
