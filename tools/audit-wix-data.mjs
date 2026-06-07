#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { auditDataset, formatAuditSummary } from './lib/wix-data-audit.mjs';
import { loadDataset, parseArgs, resolveDatasetDirectory } from './lib/wix-json-dataset.mjs';

const args = parseArgs(process.argv.slice(2));
const directory = resolveDatasetDirectory(args);
const report = auditDataset(await loadDataset(directory));

console.log(`Dataset directory: ${directory}`);
console.log(formatAuditSummary(report));

if (args.output) {
  const output = path.resolve(process.cwd(), args.output);
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`JSON report: ${output}`);
}

if (args['fail-on-issues'] && report.summary.totalIssues > 0) {
  process.exitCode = 2;
}
