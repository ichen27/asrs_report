const SUPPRESS = { suppressAuth: true };

async function findAllWhere(wixData, collection, field, value) {
  const items = [];
  let skip = 0;
  const pageSize = 1000;
  while (true) {
    const result = await wixData.query(collection)
      .eq(field, value)
      .limit(pageSize)
      .skip(skip)
      .find(SUPPRESS);
    items.push(...result.items);
    if (result.items.length < pageSize) return items;
    skip += pageSize;
  }
}

export async function removeItems(wixData, collection, items) {
  for (const item of items) {
    await wixData.remove(collection, item._id, SUPPRESS);
  }
  return items.length;
}

export async function removeWhere(wixData, collection, field, value) {
  const items = await findAllWhere(wixData, collection, field, value);
  return removeItems(wixData, collection, items);
}

export async function deleteTemplateRecords(wixData, templateLegacyId) {
  const id = Number(templateLegacyId);
  const formResult = await wixData.query('Forms')
    .eq('legacyId', id)
    .limit(1)
    .find(SUPPRESS);
  const form = formResult.items[0] || null;

  const formFields = await findAllWhere(wixData, 'FormFields', 'formLegacyId', id);
  const fieldIds = [...new Set(formFields.map((item) => item.fieldLegacyId))];
  const submissions = await findAllWhere(wixData, 'Submissions', 'formLegacyId', id);

  for (const submission of submissions) {
    await removeWhere(wixData, 'SubmissionValues', 'submissionLegacyId', submission.legacyId);
  }
  await removeItems(wixData, 'Submissions', submissions);
  await removeItems(wixData, 'FormFields', formFields);
  await removeWhere(wixData, 'SurveyDistributions', 'surveyTemplateId', String(id));

  for (const fieldId of fieldIds) {
    const remainingReferences = await wixData.query('FormFields')
      .eq('fieldLegacyId', fieldId)
      .count(SUPPRESS);
    if (remainingReferences > 0) continue;

    await removeWhere(wixData, 'FieldOptions', 'fieldLegacyId', fieldId);
    const fieldResult = await wixData.query('Fields')
      .eq('legacyId', fieldId)
      .limit(1)
      .find(SUPPRESS);
    if (fieldResult.items[0]) {
      await wixData.remove('Fields', fieldResult.items[0]._id, SUPPRESS);
    }
  }

  if (form) await wixData.remove('Forms', form._id, SUPPRESS);
  return { form, submissionsRemoved: submissions.length };
}

export async function deleteInitiativeRecords(wixData, initiativeLegacyId) {
  const id = Number(initiativeLegacyId);
  const initiativeResult = await wixData.query('Initiatives')
    .eq('legacyId', id)
    .limit(1)
    .find(SUPPRESS);
  const initiative = initiativeResult.items[0] || null;

  const forms = await findAllWhere(wixData, 'Forms', 'initiativeLegacyId', id);
  for (const form of forms) {
    await deleteTemplateRecords(wixData, form.legacyId);
  }

  const submissions = await findAllWhere(wixData, 'Submissions', 'initiativeLegacyId', id);
  for (const submission of submissions) {
    await removeWhere(wixData, 'SubmissionValues', 'submissionLegacyId', submission.legacyId);
  }
  await removeItems(wixData, 'Submissions', submissions);

  const goals = await findAllWhere(wixData, 'Goals', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'GoalProgressHistory', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'GoalEditConflicts', 'initiativeLegacyId', id);
  for (const goal of goals) {
    await removeWhere(wixData, 'GoalProgressHistory', 'goalLegacyId', goal.legacyId);
    await removeWhere(wixData, 'GoalEditConflicts', 'goalLegacyId', goal.legacyId);
  }
  await removeItems(wixData, 'Goals', goals);

  const budgets = await findAllWhere(wixData, 'InitiativeBudgets', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'BudgetHistory', 'initiativeLegacyId', id);
  for (const budget of budgets) {
    await removeWhere(wixData, 'BudgetHistory', 'budgetLegacyId', budget.legacyId);
  }
  await removeItems(wixData, 'InitiativeBudgets', budgets);

  await removeWhere(wixData, 'ReportGenerationLogs', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'Reports', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'Trends', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'InitiativeMembers', 'initiativeLegacyId', id);
  await removeWhere(wixData, 'InitiativeCategories', 'initiativeLegacyId', id);

  const initiativeFields = await findAllWhere(wixData, 'Fields', 'initiativeLegacyId', id);
  for (const field of initiativeFields) {
    const remainingReferences = await wixData.query('FormFields')
      .eq('fieldLegacyId', field.legacyId)
      .count(SUPPRESS);
    if (remainingReferences > 0) continue;
    await removeWhere(wixData, 'FieldOptions', 'fieldLegacyId', field.legacyId);
    await wixData.remove('Fields', field._id, SUPPRESS);
  }

  if (initiative) await wixData.remove('Initiatives', initiative._id, SUPPRESS);
  return { initiative, formsRemoved: forms.length };
}
