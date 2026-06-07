import { MAX_MESSAGE_BYTES } from '../../dashboard-protocol.js';
import { escapeText } from '../render.js';

function importTables(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.tables)) return value.tables;
  return [];
}

export function importFileType(fileName = '') {
  const lower = String(fileName).toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  return null;
}

export function importPreviewState(preview = {}) {
  return {
    ready: Boolean(preview.previewToken),
    totalRows: Number(preview.totalRows || 0),
    previewRows: Array.isArray(preview.previewRows) ? preview.previewRows : [],
    fileColumns: Array.isArray(preview.fileColumns) ? preview.fileColumns : [],
  };
}

export function importPreviewPayload(file = {}) {
  const fileType = file.fileType || importFileType(file.fileName);
  if (!fileType) throw new Error('Import file must be CSV or JSON.');
  const fileContent = String(file.fileContent || '');
  if (new TextEncoder().encode(fileContent).byteLength > MAX_MESSAGE_BYTES) {
    throw new Error('Import file exceeds the dashboard message limit.');
  }
  return {
    table: file.table,
    fileContent,
    fileType,
    conflictMode: file.conflictMode || 'skip',
  };
}

function renderImportTables(tables) {
  return tables.map((table) => `
    <article class="card">
      <h3>${escapeText(table.label || table.name)}</h3>
      <p class="form-help">${escapeText((table.columns || []).map((column) => `${column.name}${column.required ? '*' : ''}`).join(', '))}</p>
    </article>
  `).join('');
}

export async function renderImport(api) {
  const schemaData = await api.request('import.schemas');
  const tables = importTables(schemaData);

  return `
    <div class="dashboard-overview">
      <section class="card">
        <p class="metric-label">Import</p>
        <h2>Upload, Review, Result</h2>
        <p>Read CSV and JSON files with FileReader, preview mappings, then execute with skip, fail, or upsert conflict modes.</p>
      </section>
      <form class="card form-grid" data-form="import">
        <div class="form-field"><label>Table<select name="table">${tables.map((table) => `<option value="${escapeText(table.name)}">${escapeText(table.label || table.name)}</option>`).join('')}</select></label></div>
        <div class="form-field"><label>Conflict mode<select name="conflictMode"><option>skip</option><option>fail</option><option>upsert</option></select></label></div>
        <div class="form-field form-field-full"><label>File<input name="file" type="file" accept=".csv,.json" /></label></div>
        <div class="button-row form-field-full">
          <button type="button" class="button-primary" data-action="import-preview">Preview import</button>
          <button type="button" class="button-secondary" data-action="import-execute">Execute import</button>
          <button type="button" class="button-secondary" data-action="import-batch">Batch import</button>
        </div>
      </form>
      <section class="metric-grid">${renderImportTables(tables)}</section>
    </div>
  `;
}
