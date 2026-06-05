#!/usr/bin/env node
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { repairDataset } from './lib/wix-data-audit.mjs';
import {
  loadDataset,
  parseArgs,
  resolveDatasetDirectory,
  writeDataset,
} from './lib/wix-json-dataset.mjs';

const SITE_ID = 'cca91433-95f1-4f32-a60f-b5f6857edcf6';
const args = parseArgs(process.argv.slice(2));
const datasetName = String(args.dataset || 'sandbox').toLowerCase();
const apply = Boolean(args.apply);

if (apply && datasetName === 'live' && args['confirm-live'] !== SITE_ID) {
  throw new Error(`Live writes require --confirm-live ${SITE_ID}`);
}

const selected = {
  repairOrphans: Boolean(args['repair-orphans']),
  seedCounters: Boolean(args['seed-counters']),
  removePlaintextSecrets: Boolean(args['remove-plaintext-secrets']),
};
if (!Object.values(selected).some(Boolean)) {
  throw new Error(
    'Select at least one operation: --repair-orphans, --seed-counters, or --remove-plaintext-secrets',
  );
}

const directory = resolveDatasetDirectory(args);
const current = await loadDataset(directory);
const { dataset, changes } = repairDataset(current, selected);

console.log(`${apply ? 'Apply' : 'Dry run'} for ${datasetName}: ${changes.length} change groups`);
for (const change of changes) console.log(JSON.stringify(change));

if (apply) {
  const timestamp = new Date().toISOString().replaceAll(':', '-');
  const backupDirectory = path.resolve(process.cwd(), 'backups', 'wix', timestamp);
  await mkdir(path.dirname(backupDirectory), { recursive: true });
  await cp(directory, backupDirectory, { recursive: true });
  await writeDataset(directory, dataset);
  console.log(`Backup: ${backupDirectory}`);
  console.log(`Updated export directory: ${directory}`);
} else {
  console.log('No files changed. Pass --apply to write the repaired export.');
}
