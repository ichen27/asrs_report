export function mergeForUpdate(existing, patch) {
  if (!existing || !existing._id) {
    throw new Error('Existing Wix item is required');
  }
  return { ...existing, ...patch, _id: existing._id };
}
