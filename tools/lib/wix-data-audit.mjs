const KNOWN_PERMISSIONS = new Set([
  'audit.view',
  'budgets.manage',
  'conflicts.manage',
  'forms.create',
  'goals.manage',
  'import.manage',
  'initiatives.manage',
  'performance.view',
  'reporting.view',
  'reports.create',
  'surveys.distribute',
  'surveys.take',
  'users.manage',
]);

const ORPHAN_RULES = [
  ['FormFields', 'formLegacyId', 'Forms', 'legacyId'],
  ['FormFields', 'fieldLegacyId', 'Fields', 'legacyId'],
  ['FieldOptions', 'fieldLegacyId', 'Fields', 'legacyId'],
  ['SubmissionValues', 'submissionLegacyId', 'Submissions', 'legacyId'],
  ['GoalProgressHistory', 'goalLegacyId', 'Goals', 'legacyId'],
  ['GoalEditConflicts', 'goalLegacyId', 'Goals', 'legacyId'],
  ['BudgetHistory', 'budgetLegacyId', 'InitiativeBudgets', 'legacyId'],
  ['InitiativeMembers', 'initiativeLegacyId', 'Initiatives', 'legacyId'],
  ['Trends', 'initiativeLegacyId', 'Initiatives', 'legacyId'],
  ['Reports', 'initiativeLegacyId', 'Initiatives', 'legacyId'],
  ['ReportGenerationLogs', 'initiativeLegacyId', 'Initiatives', 'legacyId'],
  ['InitiativeCategories', 'initiativeLegacyId', 'Initiatives', 'legacyId'],
  ['InitiativeCategories', 'categoryLegacyId', 'Categories', 'legacyId'],
];

const REQUIRED_FIELDS = {
  Forms: ['formName', 'initiativeLegacyId', 'createdAt', 'updatedAt', 'isPublished'],
  SurveyDistributions: [
    'title',
    'startDate',
    'endDate',
    'recipients',
    'status',
    'createdBy',
  ],
  ReportGenerationLogs: [
    'inputCount',
    'filteredCount',
    'expressionCount',
    'sortCount',
    'trendCount',
  ],
};

function rows(dataset, collection) {
  return Array.isArray(dataset[collection]) ? dataset[collection] : [];
}

function hasValue(value) {
  return value !== null && value !== undefined && value !== '';
}

function issue(type, collection, row, detail) {
  return { type, collection, itemId: row?._id || null, detail };
}

export function auditDataset(dataset = {}) {
  const issues = [];

  for (const [collection, collectionRows] of Object.entries(dataset)) {
    if (!Array.isArray(collectionRows)) continue;
    const byLegacyId = new Map();
    for (const row of collectionRows) {
      if (!hasValue(row.legacyId)) continue;
      const key = String(row.legacyId);
      const matches = byLegacyId.get(key) || [];
      matches.push(row);
      byLegacyId.set(key, matches);
    }
    for (const [legacyId, matches] of byLegacyId) {
      if (matches.length > 1) {
        issues.push(issue('duplicateLegacyId', collection, matches[0], {
          legacyId,
          itemIds: matches.map((row) => row._id || null),
        }));
      }
    }
  }

  for (const [collection, required] of Object.entries(REQUIRED_FIELDS)) {
    for (const row of rows(dataset, collection)) {
      const missing = required.filter((field) => !hasValue(row[field]));
      if (missing.length) {
        issues.push(issue('missingRequiredFields', collection, row, { fields: missing }));
      }
    }
  }

  for (const [collection, field, parentCollection, parentField] of ORPHAN_RULES) {
    const parentValues = new Set(
      rows(dataset, parentCollection)
        .map((row) => row[parentField])
        .filter(hasValue)
        .map(String),
    );
    for (const row of rows(dataset, collection)) {
      if (!hasValue(row[field]) || parentValues.has(String(row[field]))) continue;
      issues.push(issue('orphan', collection, row, {
        field,
        value: row[field],
        parentCollection,
      }));
    }
  }

  for (const row of rows(dataset, 'AppSettings')) {
    const secretFields = Object.keys(row).filter((field) => (
      /(openai|api).*key|secret/i.test(field) && hasValue(row[field])
    ));
    if (secretFields.length) {
      issues.push(issue('plaintextSecret', 'AppSettings', row, { fields: secretFields }));
    }
  }

  for (const row of rows(dataset, 'RolePermissions')) {
    if (KNOWN_PERMISSIONS.has(row.permissionKey)) continue;
    issues.push(issue('unknownPermission', 'RolePermissions', row, {
      permissionKey: row.permissionKey ?? null,
    }));
  }

  const count = (type) => issues.filter((entry) => entry.type === type).length;
  return {
    generatedAt: new Date().toISOString(),
    summary: {
      collections: Object.values(dataset).filter(Array.isArray).length,
      rows: Object.values(dataset)
        .filter(Array.isArray)
        .reduce((total, collectionRows) => total + collectionRows.length, 0),
      duplicateLegacyIds: count('duplicateLegacyId'),
      missingRequiredFields: count('missingRequiredFields'),
      orphans: count('orphan'),
      plaintextSecrets: count('plaintextSecret'),
      unknownPermissions: count('unknownPermission'),
      totalIssues: issues.length,
    },
    issues,
  };
}

export function repairDataset(dataset = {}, options = {}) {
  const repaired = structuredClone(dataset);
  const changes = [];

  if (options.repairOrphans) {
    let changed;
    do {
      changed = false;
      const report = auditDataset(repaired);
      const orphanIds = new Map();
      for (const entry of report.issues.filter((item) => item.type === 'orphan')) {
        if (!orphanIds.has(entry.collection)) orphanIds.set(entry.collection, new Set());
        orphanIds.get(entry.collection).add(entry.itemId);
      }
      for (const [collection, ids] of orphanIds) {
        const before = rows(repaired, collection);
        const after = before.filter((row) => !ids.has(row._id || null));
        if (after.length !== before.length) {
          repaired[collection] = after;
          changes.push({ operation: 'removeOrphans', collection, count: before.length - after.length });
          changed = true;
        }
      }
    } while (changed);
  }

  if (options.removePlaintextSecrets) {
    repaired.AppSettings = rows(repaired, 'AppSettings').map((row) => {
      const next = { ...row };
      const removed = [];
      for (const field of Object.keys(next)) {
        if (/(openai|api).*key|secret/i.test(field) && hasValue(next[field])) {
          delete next[field];
          removed.push(field);
        }
      }
      if (removed.length) {
        changes.push({
          operation: 'removePlaintextSecrets',
          collection: 'AppSettings',
          itemId: row._id || null,
          fields: removed,
        });
      }
      return next;
    });
  }

  if (options.seedCounters) {
    const now = new Date().toISOString();
    const counters = new Map(rows(repaired, 'LegacyIdCounters').map((row) => [row._id, row]));
    for (const [collection, collectionRows] of Object.entries(repaired)) {
      if (!Array.isArray(collectionRows) || collection.startsWith('LegacyId')) continue;
      const ids = collectionRows.map((row) => Number(row.legacyId)).filter(Number.isFinite);
      if (!ids.length) continue;
      const id = `counter:${collection}`;
      const nextValue = Math.max(...ids) + 1;
      counters.set(id, {
        ...(counters.get(id) || {}),
        _id: id,
        collection,
        nextValue,
        updatedAt: now,
      });
      changes.push({ operation: 'seedCounter', collection, nextValue });
    }
    repaired.LegacyIdCounters = [...counters.values()];
  }

  return { dataset: repaired, changes };
}

export function formatAuditSummary(report) {
  const summary = report.summary;
  return [
    `Collections: ${summary.collections}`,
    `Rows: ${summary.rows}`,
    `Duplicate legacy IDs: ${summary.duplicateLegacyIds}`,
    `Missing required fields: ${summary.missingRequiredFields}`,
    `Orphans: ${summary.orphans}`,
    `Plaintext secrets: ${summary.plaintextSecrets}`,
    `Unknown permissions: ${summary.unknownPermissions}`,
    `Total issues: ${summary.totalIssues}`,
  ].join('\n');
}
