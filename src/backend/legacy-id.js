import wixData from 'wix-data';
import { mergeForUpdate } from 'backend/data-write';

const LOCK_TIMEOUT_MS = 5000;
const LOCK_TTL_MS = 1000;

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function ownerToken() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function findById(collection, id) {
  const result = await wixData.query(collection)
    .eq('_id', id)
    .limit(1)
    .find({ suppressAuth: true });
  return result.items[0] || null;
}

async function acquireLock(collection) {
  const id = `lock:${collection}`;
  const owner = ownerToken();
  const deadline = Date.now() + LOCK_TIMEOUT_MS;

  while (Date.now() < deadline) {
    try {
      await wixData.insert('LegacyIdLocks', {
        _id: id,
        owner,
        expiresAt: new Date(Date.now() + LOCK_TTL_MS).toISOString(),
      }, { suppressAuth: true });
      return { id, owner };
    } catch (error) {
      const existing = await findById('LegacyIdLocks', id);
      if (existing && new Date(existing.expiresAt).getTime() <= Date.now()) {
        try {
          await wixData.remove('LegacyIdLocks', existing._id, { suppressAuth: true });
        } catch (removeError) {
          // Another caller recovered the expired lock first.
        }
      }
      await sleep(5 + Math.floor(Math.random() * 10));
    }
  }

  throw new Error(`Timed out allocating legacy ID for ${collection}`);
}

async function releaseLock(lock) {
  const existing = await findById('LegacyIdLocks', lock.id);
  if (existing?.owner === lock.owner) {
    await wixData.remove('LegacyIdLocks', existing._id, { suppressAuth: true });
  }
}

async function initialNextValue(collection) {
  const result = await wixData.query(collection)
    .descending('legacyId')
    .limit(1)
    .find({ suppressAuth: true });
  const max = result.items.length ? Number(result.items[0].legacyId || 0) : 0;
  return max + 1;
}

export async function allocateLegacyId(collection) {
  const lock = await acquireLock(collection);
  try {
    const counterId = `counter:${collection}`;
    const counter = await findById('LegacyIdCounters', counterId);
    if (!counter) {
      const allocated = await initialNextValue(collection);
      await wixData.insert('LegacyIdCounters', {
        _id: counterId,
        collection,
        nextValue: allocated + 1,
        updatedAt: new Date().toISOString(),
      }, { suppressAuth: true });
      return allocated;
    }

    const allocated = Number(counter.nextValue);
    await wixData.update('LegacyIdCounters', mergeForUpdate(counter, {
      nextValue: allocated + 1,
      updatedAt: new Date().toISOString(),
    }), { suppressAuth: true });
    return allocated;
  } finally {
    await releaseLock(lock);
  }
}
