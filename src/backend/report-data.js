import { toCamelKey } from 'backend/report-engine';

async function getAllItems(queryFactory) {
  const items = [];
  let skip = 0;
  const pageSize = 1000;

  while (true) {
    const result = await queryFactory()
      .limit(pageSize)
      .skip(skip)
      .find({ suppressAuth: true });
    items.push(...result.items);
    if (result.items.length < pageSize) return items;
    skip += pageSize;
  }
}

function typedValue(value) {
  if (value.valueNumber != null) return Number(value.valueNumber);
  if (value.valueBool != null) return Boolean(value.valueBool);
  if (value.valueDate != null) return value.valueDate;
  if (value.valueJson != null) return value.valueJson;
  return value.valueText == null ? null : value.valueText;
}

export async function loadReportRows({ wixData, initiativeLegacyId }) {
  const submissions = await getAllItems(() =>
    wixData.query('Submissions').eq('initiativeLegacyId', Number(initiativeLegacyId)));
  if (!submissions.length) return { rows: [], attributes: [] };

  const submissionIds = submissions.map((submission) => submission.legacyId);
  const values = [];
  const chunkSize = 300;
  for (let index = 0; index < submissionIds.length; index += chunkSize) {
    const chunk = submissionIds.slice(index, index + chunkSize);
    values.push(...await getAllItems(() =>
      wixData.query('SubmissionValues').hasSome('submissionLegacyId', chunk)));
  }

  const fieldIds = [...new Set(values.map((value) => value.fieldLegacyId))];
  const fields = fieldIds.length
    ? await getAllItems(() => wixData.query('Fields').hasSome('legacyId', fieldIds))
    : [];
  const fieldsById = new Map(fields.map((field) => [field.legacyId, field]));
  const attributes = fields.map((field) => field.fieldLabel || field.fieldKey)
    .filter(Boolean);

  const rowsBySubmission = new Map(submissions.map((submission) => [
    submission.legacyId,
    { id: submission.legacyId },
  ]));

  for (const value of values) {
    const field = fieldsById.get(value.fieldLegacyId);
    const row = rowsBySubmission.get(value.submissionLegacyId);
    if (!field || !row) continue;
    const attribute = field.fieldLabel || field.fieldKey;
    if (!attribute) continue;
    row[toCamelKey(attribute)] = typedValue(value);
  }

  return {
    rows: [...rowsBySubmission.values()],
    attributes,
  };
}
