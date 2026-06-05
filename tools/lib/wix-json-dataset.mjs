import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function loadDataset(directory) {
  const dataset = {};
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || path.extname(entry.name) !== '.json') continue;
    const collection = path.basename(entry.name, '.json');
    const parsed = JSON.parse(await readFile(path.join(directory, entry.name), 'utf8'));
    dataset[collection] = Array.isArray(parsed) ? parsed : (parsed.items || []);
  }
  return dataset;
}

export async function writeDataset(directory, dataset) {
  await mkdir(directory, { recursive: true });
  for (const [collection, rows] of Object.entries(dataset)) {
    if (!Array.isArray(rows)) continue;
    await writeFile(
      path.join(directory, `${collection}.json`),
      `${JSON.stringify(rows, null, 2)}\n`,
    );
  }
}

export function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

export function resolveDatasetDirectory(args, cwd = process.cwd()) {
  if (args.input) return path.resolve(cwd, args.input);
  const dataset = String(args.dataset || 'sandbox').toLowerCase();
  const envKey = `WIX_DATA_${dataset.toUpperCase()}_DIR`;
  if (process.env[envKey]) return path.resolve(process.env[envKey]);
  return path.resolve(cwd, 'backups', 'wix', dataset);
}
