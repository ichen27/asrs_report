# ASRS (TM17) — Backend API Reference

Expected behavior of every Velo backend function, callable from front-end page code via `import { fn } from 'backend/<module>.jsw'`. Derived from the ported source. Read functions are open; write functions self-gate on permission keys via `getCurrentAccess`.

**Modules:** asrs · initiatives · initiativesAdmin · reports · reportsAdmin · surveys · goals · budgets · trends · admin · fields · conflicts · categoriesAdmin · importData · qr

---

## asrs.jsw

Velo backend module providing the access-control resolver for the ASRS app. It maps the current Wix member to a `UserProfiles` row, resolves their role's permission keys, and returns a normalized access object consumed by every other gated `.jsw` module. Only `getCurrentAccess` is exported; `getMyProfile` and `resolvePermissions` are internal helpers.

### getCurrentAccess

- **Signature**: `getCurrentAccess()`
- **Purpose**: Resolves the currently logged-in member into their role, permission keys, staff/admin flag, email, and legacy id.
- **Input**: None. Identity is derived from the session via `currentMember.getMember()`.
- **Returns**: An object:
  ```
  {
    role: string | null,
    permissions: string[],        // permissionKey values for the role
    isStaffOrAdmin: boolean,
    email: string | null,
    userLegacyId: <profile.legacyId> | null
  }
  ```
  When no member is logged in (or no profile resolvable), returns `{ role: null, permissions: [], isStaffOrAdmin: false, email: null, userLegacyId: null }`.
- **Permission**: none / read-only. This is the function that *produces* the access object other modules gate on; it enforces no permission itself.
- **Collections**:
  - `UserProfiles` (read; may **write** via helper — see caveats): looked up by `memberId`, falling back to `email`.
  - `RolePermissions` (read): queried by `role`, capped at `limit(50)`, to collect `permissionKey` values.
- **Errors/caveats**:
  - Does not throw on the unauthenticated path — returns the all-null/empty access object instead.
  - Has a **side effect via `getMyProfile`**: if no profile matches `memberId`, it will `update` an email-matched profile to attach the `memberId`, or `insert` a brand-new profile with `{ memberId, email, role: 'public' }`. So calling this can create/mutate a `UserProfiles` row for first-time members.
  - All Wix Data calls use `{ suppressAuth: true }`, bypassing collection-level permissions.
  - `email` is lowercased on lookup/creation; `userLegacyId` is `null` unless the profile carries a `legacyId`.
  - `isStaffOrAdmin` is delegated to `isStaffOrAdmin(permissions)` from `backend/access`, derived purely from the resolved permission keys (no separate role check).
  - A role with no matching `RolePermissions` rows yields an empty `permissions` array (and thus `isStaffOrAdmin: false`).

---

## initiatives.jsw

Initiatives backend, ported from TM17 `src/app/api/initiatives/*`. SQLite joins/subqueries are re-expressed as separate Wix Data queries (no joins). All queries run with `{ suppressAuth: true }`. There is an internal helper `countSubmissions(initiativeLegacyId)` (not exported) that counts `Submissions` rows where `initiativeLegacyId` matches, returning `0` on any error.

### `listInitiatives()`

- **Signature**: `listInitiatives()`
- **Purpose**: Returns all initiatives with derived submission counts for dashboard / management views.
- **Input**: none.
- **Returns**: `{ initiatives: Array<{ id, name, description, attributes, summary, chartData, submissionCount, createdAt, updatedAt }> }`, where `id` = `legacyId`, `name` = `initiativeName || ''`, `description` = `description || ''`, `attributes` = `attributes || []`, `summary` = `summaryJson || null`, `chartData` = `chartDataJson || null`, `submissionCount` = count from `countSubmissions`, and `createdAt`/`updatedAt` default to `null`.
- **Permission**: none / read-only (no `getCurrentAccess` gate; `suppressAuth: true`).
- **Collections**: reads `Initiatives` (limit 100); reads `Submissions` once per initiative via `countSubmissions`.
- **Errors/caveats**: Does not throw on its own; `countSubmissions` swallows errors and returns `0`. Capped at 100 initiatives. Performs one count query per initiative (N+1 query pattern). Empty collection yields `{ initiatives: [] }`.

### `listInitiativeOptions()`

- **Signature**: `listInitiativeOptions()`
- **Purpose**: Lightweight id + name list for the Visual Data dropdown.
- **Input**: none.
- **Returns**: `Array<{ id, name }>`, where `id` = `legacyId` and `name` = `initiativeName || \`Initiative ${legacyId}\``, sorted ascending by `initiativeName`.
- **Permission**: none / read-only (ungated; `suppressAuth: true`).
- **Collections**: reads `Initiatives` (limit 100).
- **Errors/caveats**: No try/catch — a query failure propagates. Capped at 100 items. Empty collection yields `[]`. Returns a bare array, not an object wrapper.

### `getInitiativeReportData(legacyId)`

- **Signature**: `getInitiativeReportData(legacyId)`
- **Purpose**: Returns the data the Visual Data page renders for one initiative — summary stats, chart data, submission count, and enabled trends.
- **Input**: `legacyId` (required) — initiative legacy id; coerced via `Number(legacyId)` before querying.
- **Returns**: `null` if no matching initiative; otherwise `{ id, name, description, summary, chartData, submissionCount, trends }`, where `summary` = `summaryJson || null`, `chartData` = `chartDataJson || null`, and `trends` = `Array<{ key, direction, magnitude, timePeriod, description, attributes }>` (`direction` defaults `'stable'`, `magnitude` defaults `0`, `timePeriod`/`description` default `''`, `attributes` defaults `[]`).
- **Permission**: none / read-only (ungated; `suppressAuth: true`).
- **Collections**: reads `Initiatives` (by `legacyId`), `Trends` (by `initiativeLegacyId`, limit 100), and `Submissions` via `countSubmissions`.
- **Errors/caveats**: Returns `null` (not throwing) when the initiative is not found. Only trends with `enabledDisplay !== false` are included (i.e. `undefined`/missing counts as enabled). Trends capped at 100. `legacyId` is matched as a Number, so non-numeric input yields `NaN` and no match.

---

## initiativesAdmin.jsw

Backend module for managing ASRS initiatives, their members, participants, and submission data. Uses `legacyId` integer keys (not Wix `_id`) as the public identifier, manually joins across collections (Wix Data has no joins), and gates all mutations on the `initiatives.manage` permission via `getCurrentAccess`. All queries/writes use `{ suppressAuth: true }`. Audit events are written through `logAudit` from `backend/asrs.jsw`.

Several internal helpers (`nextLegacyId`, `getInitiativeByLegacyId`, `getCategoryNameForInitiative`, `countSubmissions`, `getSubmissionsForInitiative`, `computeParticipantCount`, `computeAvgScore`, `getUserByLegacyId`, `safeArray`, `safeObject`, `toInitiativeDto`, `displayValue`) are **not exported** and are documented only where they affect exported behavior.

The shared `toInitiativeDto(row)` shape returned by the list/get/create/update functions is:
```
{
  id, name, description, attributes[], questions[], settings{},
  status,            // settings.status or 'Active'
  category,          // joined Categories.categoryName, else settings.category, else null
  participant_count, // distinct linked submitters
  submission_count,
  avg_score,         // AVG over Goals of (currentValue/targetValue)*100, rounded to 0.1
  created_at, updated_at
}
```

---

### listInitiatives

- **Signature**: `listInitiatives()`
- **Purpose**: Returns all initiatives as enriched DTOs.
- **Input**: none.
- **Returns**: `{ initiatives: InitiativeDto[] }` (each item is the `toInitiativeDto` shape above).
- **Permission**: none / read-only (ungated).
- **Collections**: reads `Initiatives`; per row also reads `InitiativeCategories`, `Categories`, `Submissions`, `Goals` (via `toInitiativeDto`).
- **Errors/caveats**: capped at 1000 initiatives. Empty collection returns `{ initiatives: [] }`. Per-initiative aggregation runs serially across multiple collections, so cost scales with N initiatives.

---

### getInitiative

- **Signature**: `getInitiative(id)`
- **Purpose**: Returns one initiative DTO by legacy id.
- **Input**: `id` (required) — initiative `legacyId`, coerced via `Number()`.
- **Returns**: `{ initiative: InitiativeDto }`.
- **Permission**: none / read-only (ungated).
- **Collections**: reads `Initiatives`; plus `InitiativeCategories`, `Categories`, `Submissions`, `Goals` via `toInitiativeDto`.
- **Errors/caveats**: throws `Error('Initiative not found')` with `code = 'NOT_FOUND'` if no row matches.

---

### createInitiative

- **Signature**: `createInitiative(body = {})`
- **Purpose**: Creates a new initiative with an auto-assigned legacy id.
- **Input**: `body` object — `name` (required, trimmed string), `description` (optional string), `attributes` (optional array), `questions` (optional array), `settings` (optional object). Non-array/non-object values fall back to `[]`/`{}`.
- **Returns**: `{ success: true, initiative: InitiativeDto }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads/writes `Initiatives` (dup-name check, `nextLegacyId`, insert); reads `InitiativeCategories`, `Categories`, `Submissions`, `Goals` for the returned DTO; writes audit log.
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')` without permission; `'Missing required field: name'` (`code='BAD_REQUEST'`) when name is empty; `'Initiative with the same name already exists'` (`code='CONFLICT'`) emulating `UNIQUE(initiative_name)`. `legacyId` assigned via max+1 (`nextLegacyId`), which is not concurrency-safe. Emits `initiative.created` audit event.

---

### updateInitiative

- **Signature**: `updateInitiative(id, body = {})`
- **Purpose**: Updates an existing initiative's fields.
- **Input**: `id` (required) legacy id; `body` — `name` (required, trimmed), `description` (optional), `attributes`/`questions` (optional arrays; if not an array, the existing value is retained), `settings` (optional object; if not a plain object, existing retained).
- **Returns**: `{ success: true, initiative: InitiativeDto }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads/writes `Initiatives`; reads `InitiativeCategories`, `Categories`, `Submissions`, `Goals` for the DTO; writes audit log.
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')`; `'Initiative not found'` (`code='NOT_FOUND'`); `'Missing required field: name'` (`code='BAD_REQUEST'`); `'Initiative with the same name already exists'` (`code='CONFLICT'`, dup check excludes self via `.ne('legacyId', ...)`). Preserves original `createdAt`, refreshes `updatedAt`. Emits `initiative.updated` audit event.

---

### deleteInitiative

- **Signature**: `deleteInitiative(id)`
- **Purpose**: Deletes an initiative by legacy id.
- **Input**: `id` (required) — initiative `legacyId`.
- **Returns**: `{ success: true }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads then removes from `Initiatives`; writes audit log.
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')`; `'Initiative not found'` (`code='NOT_FOUND'`). Hard-deletes the `Initiatives` row only — does NOT cascade to `InitiativeMembers`, `Submissions`, `Goals`, or `InitiativeCategories` (orphaned rows remain). Emits `initiative.deleted` audit event.

---

### getInitiativeMembers

- **Signature**: `getInitiativeMembers(id)`
- **Purpose**: Returns the full member/participant/submission roll-up for one initiative.
- **Input**: `id` (required) — initiative `legacyId`.
- **Returns**:
  ```
  {
    success: true,
    members: [{ member_id, role, joined_at, user_id, first_name, last_name, email, phone_number, user_type }],
    participants: [{ user_id, first_name, last_name, email, phone_number, user_type, first_submission, submission_count }],
    submissions: [{ submission_id, submitted_at, submitted_by_user_id, first_name, last_name, email, values: [{ field_label, value }] }],
    totalMembers, totalParticipants, totalSubmissions, anonymousSubmissions
  }
  ```
- **Permission**: `initiatives.manage` (this read is intentionally gated — the original endpoint gated it on the same write permission, preserved per the inline note).
- **Collections**: reads `InitiativeMembers`, `UserProfiles`, `Submissions`, `SubmissionValues`, `Fields`.
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')` without permission. All queries capped at 1000 rows (members, submissions, submission values, fields). Participants are distinct linked submitters sorted by earliest submission desc; submissions with null `submittedByUserLegacyId` are counted in `anonymousSubmissions` and excluded from participants. `member_id` is the `legacyId` of the `InitiativeMembers` row. Performs per-row `getUserByLegacyId` lookups (N+1 read pattern). `value` is rendered via internal `displayValue` precedence: text → number → date → bool (`'Yes'`/`'No'`) → json → null.

---

### addInitiativeMember

- **Signature**: `addInitiativeMember(id, body = {})`
- **Purpose**: Adds an existing user (looked up by email) as a member of an initiative.
- **Input**: `id` (required) initiative `legacyId`; `body` — `email` (required string), `role` (optional, defaults to `'participant'`).
- **Returns**: `{ success: true, member: { member_id, user_id, first_name, last_name, email, role } }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads `UserProfiles` (email lookup), reads/writes `InitiativeMembers` (dup check, `nextLegacyId`, insert).
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')`; `'Email is required'` (`code='BAD_REQUEST'`) if email missing/non-string; `'No user found with email "..."'` (`code='NOT_FOUND'`); `'User is already a member of this initiative'` (`code='CONFLICT'`). Email lookup normalizes to trimmed lowercase with an exact-match query, falling back to a `contains` match to tolerate non-lowercased stored emails. Does NOT create new users — the user must already exist in `UserProfiles`. No audit event is written.

---

### removeInitiativeMember

- **Signature**: `removeInitiativeMember(id, memberId)`
- **Purpose**: Removes a member from an initiative.
- **Input**: `id` (required) initiative `legacyId`; `memberId` (required) — the `InitiativeMembers` row `legacyId`.
- **Returns**: `{ success: true }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads then removes from `InitiativeMembers`.
- **Errors/caveats**: throws `Error('Forbidden: initiatives.manage')`; `'memberId is required'` (`code='BAD_REQUEST'`) when `memberId` is null/undefined/empty string; `'Member not found'` (`code='NOT_FOUND'`) when no row matches both `memberId` and the initiative. No audit event is written.

---

## reports.jsw

Ported from TM17 `src/app/api/reports/*`. Only read-only listing endpoints were migrated; the create/update/delete/reorder/ai-insights endpoints present in TM17 are **not** exported here. Both functions are ungated (no `getCurrentAccess`) and run with `{ suppressAuth: true }`.

> Caveat (module-wide): The migrated `Reports` collection is currently empty (reports were never populated in TM17), so these functions return correctly-shaped but empty results until reports exist. Visual Data charts are sourced from `initiatives.getInitiativeReportData`, not this module.

Each report is shaped by the internal `toDto(r, initiativeName)` helper:
```
{ id, initiativeId, initiativeName, name, description, status, displayOrder, createdAt, reportData }
```
where `id = r.legacyId`, `initiativeId` is `Number(r.initiativeLegacyId)` or `null`, `status` defaults to `'draft'`, `displayOrder` defaults to `0`, and `reportData` defaults to `{}`.

### listPublishedReports

- **Signature**: `listPublishedReports()`
- **Purpose**: Returns all published reports across every initiative, ordered for public display.
- **Input**: none.
- **Returns**: `{ reports: ReportDto[] }` — only reports whose `status` is `'published'` (case-insensitive), sorted ascending by `displayOrder`.
- **Permission**: none / read-only (no `getCurrentAccess`; uses `suppressAuth: true`).
- **Collections**: reads `Reports` (limit 1000) and `Initiatives` (limit 100, via `initiativeNameMap` to resolve `initiativeName`).
- **Errors/caveats**: No explicit throws; propagates any `wixData.query` rejection. Returns `{ reports: [] }` while the `Reports` collection is empty. Initiative names beyond the first 100 initiatives are not resolved (limit 100); reports beyond 1000 are not returned.

### listReportsByInitiative

- **Signature**: `listReportsByInitiative(legacyId, includeAll = false)`
- **Purpose**: Returns the reports for a single initiative (published only by default).
- **Input**:
  - `legacyId` (required) — the initiative's legacy id; coerced via `Number(legacyId)` and matched against the `initiativeLegacyId` field.
  - `includeAll` (optional, default `false`) — when `true`, returns reports of any status; when `false`, only `'published'` reports.
- **Returns**: `{ reports: ReportDto[] }` — filtered as above and sorted ascending by `displayOrder`.
- **Permission**: none / read-only (no `getCurrentAccess`; uses `suppressAuth: true`).
- **Collections**: reads `Reports` (filtered `eq('initiativeLegacyId', id)`, limit 1000) and `Initiatives` (limit 100, via `initiativeNameMap`).
- **Errors/caveats**: No explicit throws; propagates `wixData.query` rejections. A non-numeric `legacyId` becomes `NaN` and matches nothing, yielding `{ reports: [] }`. Returns `{ reports: [] }` while the collection is empty. The `initiativeName` is taken from the name map keyed by the requested `id`.

---

## reportsAdmin.jsw

Velo CLASSIC backend web module porting the TM17_ASRS `/api/reports` endpoints. Wix Data has no SQL joins, so related lookups are done with separate queries keyed by `legacyId`. All exported functions enforce permissions via `getCurrentAccess` (imported from `backend/asrs.jsw`). Permission keys are checked against `access.permissions`; a missing key throws `Forbidden: <key>`.

### listReports

- **Signature**: `listReports(opts = {})`
- **Purpose**: Lists reports, optionally filtered by initiative and a `createdAt` date range, ordered by `displayOrder` ASC then `createdAt` DESC.
- **Input**: `opts` (optional object) — `initiativeId` (optional, coerced to Number; filters `initiativeLegacyId`), `startDate` (optional string; `createdAt >=`), `endDate` (optional string; `createdAt <=` with `T23:59:59` appended).
- **Returns**: `{ reports: ReportDto[] }`, where each `ReportDto` is `{ id, _id, survey_id, initiative_id, initiative_name, name, description, status, created_by, display_order, created_at, report_data (string), report_snapshot (parsed object|null) }`.
- **Permission**: `reporting.view`
- **Collections**: reads `Reports`, `Initiatives` (batched name lookup).
- **Errors/caveats**: Returns `{ reports: [] }` on empty collection. Initiative names resolved via a single batched `hasSome('legacyId', ...)` lookup (LEFT-JOIN style; unmatched names are null).

### getReport

- **Signature**: `getReport(id)`
- **Purpose**: Fetches a single report by `legacyId`.
- **Input**: `id` (required, coerced to Number) — the report's `legacyId`.
- **Returns**: `{ report: ReportDto }` (same DTO shape as `listReports`).
- **Permission**: `reporting.view`
- **Collections**: reads `Reports`, `Initiatives` (single name lookup).
- **Errors/caveats**: Throws `Report not found` if no matching row. `initiative_name` is null when the report has no/unmatched `initiativeLegacyId`.

### createReport

- **Signature**: `createReport(body = {})`
- **Purpose**: Creates a report, computing summary + chart data from real submission data, storing a versioned snapshot, writing a generation-log entry, and optionally generating AI insights.
- **Input**: `body` object — `initiativeId` (required, must coerce to a non-zero Number), `name` (optional), `description` (optional), `createdBy` (optional), `filters` (optional plain object, else `{}`), `expressions` (optional array, else `[]`), `sorts` (optional array, else `[]`), `trendConfig` (optional; defaults to `{ variables: [], enabledCalc: false, enabledDisplay: true }`), `includeAiInsights` (optional boolean).
- **Returns**: `{ success: true, reportId: <legacyId>, _id: <wix _id> }`.
- **Permission**: `reports.create`
- **Collections**: reads `Initiatives`, `Submissions`, `Forms`, `FormFields`, `Fields`, `SubmissionValues` (via `computeSummaryAndCharts`); inserts into `Reports`, `ReportGenerationLogs` (and updates it); inserts into `AuditLog` (event `report.created`); may read `AppSettings` and Wix Secrets for the OpenAI key when `includeAiInsights` is set.
- **Errors/caveats**: Throws `Valid initiativeId is required` (missing/NaN) or `No data found for this initiative` (initiative not found). On any failure, the generation-log row is marked `failed` before the error re-throws. The report-engine pipeline (filters/expressions/sorts/trends) is NOT ported — `metrics`, `explainability`, `filteredTableData`, and `trendData` are stored empty; only `summary` and `chartData` carry real computed values. `reportId` in the snapshot is the synthetic string `RPT-db-<initiativeId>`. AI insights require an OpenAI key (AppSettings `openai_api_key` row or `OPENAI_API_KEY` secret); if absent or the call fails, `aiInsights` is null and `aiStatus` is `failed` but creation still succeeds.

### updateReport

- **Signature**: `updateReport(body = {})`
- **Purpose**: Updates the `name`, `description`, and/or `status` of an existing report.
- **Input**: `body` object — `id` (required, coerce to non-zero Number), `name` (optional), `description` (optional), `status` (optional). Only keys present (`!== undefined`) are patched.
- **Returns**: `{ success: true, report: ReportDto }` (DTO of the updated row).
- **Permission**: `reports.create`
- **Collections**: reads/writes `Reports`; reads `Initiatives` (name lookup); inserts into `AuditLog` (event `report.updated`, payload `{ changes }`).
- **Errors/caveats**: Throws `Valid report id is required` (missing/NaN) or `Report not found`. Does not recompute snapshot/summary — metadata-only update.

### deleteReport

- **Signature**: `deleteReport(id)`
- **Purpose**: Deletes a report by `legacyId`.
- **Input**: `id` (required, coerce to non-zero Number) — the report's `legacyId`.
- **Returns**: `{ success: true }`.
- **Permission**: `reports.create`
- **Collections**: reads/removes `Reports`; inserts into `AuditLog` (event `report.deleted`).
- **Errors/caveats**: Throws `Valid report id is required` (missing/NaN) or `Report not found`.

### reorderReports

- **Signature**: `reorderReports(order)`
- **Purpose**: Bulk-updates `displayOrder` for a list of reports.
- **Input**: `order` (required, non-empty array) of `{ id, display_order }` (both coerced to Number).
- **Returns**: `{ success: true }`.
- **Permission**: `reports.create`
- **Collections**: reads/writes `Reports` (one `findByLegacyId` + `update` per item).
- **Errors/caveats**: Throws `order array is required` if not a non-empty array. Items whose `id` matches no row are silently skipped (`continue`). No audit-log entry is written.

### getReportAiInsights

- **Signature**: `getReportAiInsights(reportId)`
- **Purpose**: Returns cached AI insights from a report's stored snapshot (no generation).
- **Input**: `reportId` (required, coerce to Number `>= 1`) — the report's `legacyId`.
- **Returns**: `{ insights: <aiInsights object|null>, cached: <boolean> }` (`cached` is true when insights exist).
- **Permission**: `reports.create`
- **Collections**: reads `Reports`.
- **Errors/caveats**: Throws `Valid reportId is required` (missing/NaN/`<1`) or `Report not found`. Read-only; does not call OpenAI. Returns `{ insights: null, cached: false }` when the snapshot has no cached insights.

### generateReportAiInsights

- **Signature**: `generateReportAiInsights(body = {})`
- **Purpose**: Generates (or returns cached) AI insights via OpenAI for a report and caches them back into the report's snapshot.
- **Input**: `body` object — `reportId` (required, coerce to Number `>= 1`), `regenerate` (optional boolean; when not strictly `true`, valid cached insights are returned without a new call).
- **Returns**: On success `{ success: true, insights, cached: <boolean> }` (`cached: true` if existing insights returned, `false` if newly generated). On AI failure `{ success: false, code, error }` where `code` is `AI_NOT_CONFIGURED` (key missing) or `AI_UNAVAILABLE`.
- **Permission**: `reports.create`
- **Collections**: reads/writes `Reports` (caches insights into `reportData`); reads `AppSettings` and Wix Secrets (`OPENAI_API_KEY`) to resolve the OpenAI key.
- **Errors/caveats**: Throws `Valid reportId is required` or `Report not found`. Calls OpenAI `gpt-4o` (`response_format: json_object`, temperature 0.4); requires an OpenAI API key from AppSettings `openai_api_key` row or the `OPENAI_API_KEY` secret. Returns a structured failure (not a throw) when the key is missing, the call is non-OK (429 -> "Rate limited" message), or parsing fails. Newly generated insights are only written back when the snapshot already has a `results` object.

---

## surveys.jsw

Wix Velo CLASSIC backend web module ported from the TM17_ASRS Next.js `/api/surveys*` routes. Permission gating uses `requirePermission(key)` which calls `getCurrentAccess()` from `backend/asrs.jsw` and throws `Forbidden: <key>` if the access object lacks that key in `permissions`. All Wix Data calls use `{ suppressAuth: true }`. Mutating, permissioned functions write an `AuditLog` row (best-effort, never throws). IDs throughout are application-level `legacyId` integers, not Wix `_id`.

Collections referenced: `Submissions`, `SubmissionValues`, `Forms`, `FormFields`, `Fields`, `FieldOptions`, `SurveyDistributions`, `LegacySurveys`, `Reports`, `Initiatives`, `AuditLog`.

### submitSurvey

- **Signature**: `submitSurvey(body)`
- **Purpose**: Validates and persists a public survey submission, generates a (optionally AI-backed) report, dedupes, and increments the active distribution's response count.
- **Input**: `body` (required object) — `{ name: string (required), email: string (required, must match email regex), responses: object (required), templateId?: string }`. An effective template id may also come from `responses.templateId`; template field answers, if validated, are read from `responses.templateAnswers`.
- **Returns**: `{ success: true, surveyId: number, submittedAt: string, survey: { id, name, email, responses, submittedAt }, report: <reportData object>, ai_configured: boolean }`.
- **Permission**: none (public/anonymous submit, matching original).
- **Collections**: reads `LegacySurveys` (dup check), `Forms`, `FormFields`, `SurveyDistributions`; writes `LegacySurveys`, `Reports`, `SurveyDistributions` (response count), and best-effort `Submissions` + `SubmissionValues`.
- **Errors/caveats**: throws `Invalid payload` / `Missing or invalid \`name\`` / `Missing or invalid \`email\`` / `Missing or invalid \`responses\` object` from validation; throws `Duplicate submission detected` (`err.code = 409`) when same email + identical responses already exist; throws `Validation failed` (`err.code = 400`, `err.field_errors`) when required template answers are missing. `report` is AI-generated only if `OPENAI_API_KEY` secret is set and the OpenAI (gpt-4o) call succeeds; otherwise returns basic stats with `aiGenerated: false`. Normalized `Submissions`/`SubmissionValues` insertion only happens when a matching `Forms` row and `responses.templateAnswers` exist, and is fully best-effort (swallowed errors).

### listSurveys

- **Signature**: `listSurveys(surveyId)`
- **Purpose**: Lists all surveys (or one by id) joined with their report data.
- **Input**: `surveyId` (optional number/string legacyId) — if provided, returns just that survey; otherwise all, newest first.
- **Returns**: `{ surveys: [ { id, name, email, responses, submittedAt, report, reportCreatedAt } ] }` (`report`/`reportCreatedAt` null if none).
- **Permission**: `surveys.distribute` (PII-sensitive — exposes name/email).
- **Collections**: reads `LegacySurveys`, `Reports`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute` if ungranted. Empty collection yields `{ surveys: [] }`. A non-existent `surveyId` yields an empty array, not an error.

### deleteSurvey

- **Signature**: `deleteSurvey(surveyId)`
- **Purpose**: Deletes a survey and its associated report(s).
- **Input**: `surveyId` (required, coerced to number).
- **Returns**: `{ success: true, surveyId: number }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads/removes `Reports`, `LegacySurveys`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute`; throws `Missing or invalid surveyId` if `surveyId` is missing/NaN/0. Idempotent if the survey is already gone (no throw).

### getActiveSurveys

- **Signature**: `getActiveSurveys()`
- **Purpose**: Returns the public list of currently active distributions with minimal, non-PII fields.
- **Input**: none.
- **Returns**: `{ surveys: [ { id, templateId, title, endDate, initiativeName } ] }` (`initiativeName` may be null).
- **Permission**: none (public, no recipient emails or internal IDs leaked).
- **Collections**: reads `SurveyDistributions`, `Forms`, `Initiatives`.
- **Errors/caveats**: skips rows with `status === 'closed'` or where today is outside `[startDate, endDate]`. Empty/no-match yields `{ surveys: [] }`.

### createDistribution

- **Signature**: `createDistribution(body)`
- **Purpose**: Creates a survey distribution (scheduling window + recipients) and audit-logs it.
- **Input**: `body` (required object) — `{ survey_template_id (required), title (required), start_date (required, ISO date string), end_date (required, ISO date string), recipient_emails?: string[] (default []), created_by_user_id?: number }`.
- **Returns**: `{ success: true, distribution_id: number, status: 'pending'|'active', message: string }`.
- **Permission**: `surveys.distribute`.
- **Collections**: writes `SurveyDistributions`, `AuditLog`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute`; throws on missing required fields, `Invalid date format...`, `end_date must be after start_date`, or `start_date cannot be in the past`. `responseCount` initialized to 0; `status` is `active` if today falls within the window, else `pending`.

### listDistributions

- **Signature**: `listDistributions()`
- **Purpose**: Lists all distributions, recomputing and persisting each one's status against today's date.
- **Input**: none.
- **Returns**: `{ distributions: [ { distribution_id, survey_template_id, title, start_date, end_date, status, recipient_emails, response_count, created_at, created_by_user_id } ] }`.
- **Permission**: `surveys.take`.
- **Collections**: reads and updates `SurveyDistributions`.
- **Errors/caveats**: throws `Forbidden: surveys.take`. Has a side effect: writes back the computed status (`closed`/`active`/`pending`) when it differs from stored; `closed` rows are never recomputed. Empty collection yields `{ distributions: [] }`.

### listTemplates

- **Signature**: `listTemplates()`
- **Purpose**: Returns all published Forms as survey templates with their fully built question arrays (using UI types).
- **Input**: none.
- **Returns**: array `[ { id, title, description, initiative_id, questions: [ { id, text: { question, type, required, scope, initiative_id, validation_rules, options?, subQuestions?, help_text? } } ], createdAt, published } ]`.
- **Permission**: none (public, read-only).
- **Collections**: reads `Forms` (`isPublished === true`), `FormFields`, `Fields`, `FieldOptions`.
- **Errors/caveats**: returns `[]` when no published forms exist. `buildQuestions(..., true)` maps to UI types via `validation_rules.ui_type`; skips form fields whose `Fields` row is missing.

### createTemplate

- **Signature**: `createTemplate(body)`
- **Purpose**: Creates a new survey template by inserting a Form plus its Fields, FormFields, and FieldOptions, then audit-logs it.
- **Input**: `body` (required object) — `{ title (required), description?, questions (required array), initiative_id? (default 1) }`. Each question is a `{ text: {...} }` wrapper or a bare text object with `{ question, type, required?, options?, subQuestions?, help_text?, scope?, validation_rules?, form_validation_rules?, field_id? }`.
- **Returns**: `{ id, title, description, initiative_id, questions: [ { id, text: {...} } ], createdAt, published: true }`.
- **Permission**: `forms.create`.
- **Collections**: reads `Fields` (reuse by `field_id`); writes `Forms`, `Fields`, `FormFields`, `FieldOptions`, `AuditLog`.
- **Errors/caveats**: throws `Forbidden: forms.create`; throws `Invalid payload` if `title` missing or `questions` not an array. New form is created with `isPublished: true`. UI types are mapped to DB types via `UI_TO_DB_TYPE` (textarea/email/url→text, checkbox→boolean unless it carries options→multiselect, radio→choice); the original UI type is preserved in `validationRules.ui_type` when it differs. Existing `Fields` are reused only when `field_id` is a number matching a legacyId.

### deleteTemplate

- **Signature**: `deleteTemplate(templateId)`
- **Purpose**: Deletes a template (Form) and cascades its surveys, reports, and distributions.
- **Input**: `templateId` (required, coerced to number).
- **Returns**: `{ success: true, templateId: number }`.
- **Permission**: `forms.create`.
- **Collections**: reads `Forms`, `LegacySurveys`, `Reports`, `SurveyDistributions`; removes `Reports`, `LegacySurveys`, `SurveyDistributions`, `Forms`; writes `AuditLog`.
- **Errors/caveats**: throws `Forbidden: forms.create`; throws `Missing or invalid templateId` if missing/NaN/0. Matches surveys by `responses.templateId === id`. Does NOT delete `Submissions` (that cascade lives only in `deleteTemplateById`). Scans the entire `LegacySurveys` collection (limit 1000).

### getTemplate

- **Signature**: `getTemplate(templateId)`
- **Purpose**: Fetches a single template by legacyId, including initiative name and built questions (using DB types).
- **Input**: `templateId` (required legacyId).
- **Returns**: `{ id, title, description, initiative_id, initiative_name, questions: [ { id, text: {...} } ], createdAt, published }`.
- **Permission**: none (public, read-only).
- **Collections**: reads `Forms`, `Initiatives`, `FormFields`, `Fields`, `FieldOptions`.
- **Errors/caveats**: throws `Template ID is required` if falsy; throws `No survey template exists with ID: <id>` (`err.code = 404`) if not found. Uses `buildQuestions(..., false)` so `type` reflects the raw DB field type (not the UI type).

### updateTemplate

- **Signature**: `updateTemplate(templateId, body)`
- **Purpose**: Updates a template's basic fields (title/description/publish state) and audit-logs it.
- **Input**: `templateId` (required, coerced to number); `body` (optional object) — `{ title?, description?, published?: boolean, status?: 'active'|other }`. `status` maps to `isPublished` (`'active'` → true). Only provided keys are patched.
- **Returns**: `{ success: true, template: { id, title, description, published, updated_at } }`.
- **Permission**: `forms.create`.
- **Collections**: reads/updates `Forms`; writes `AuditLog`.
- **Errors/caveats**: throws `Forbidden: forms.create`; throws `Invalid template ID` if missing/NaN/0; throws `Template not found` (`err.code = 404`) if absent. Does not edit questions/fields — basic fields only. If both `published` and `status` are sent, `status` wins (applied last).

### deleteTemplateById

- **Signature**: `deleteTemplateById(templateId)`
- **Purpose**: Deletes a template and cascades its surveys, reports, submissions, and distributions.
- **Input**: `templateId` (required, coerced to number).
- **Returns**: `{ success: true, templateId: number }`.
- **Permission**: `forms.create`.
- **Collections**: reads `Forms`, `LegacySurveys`, `Reports`, `Submissions`, `SurveyDistributions`; removes `Reports`, `LegacySurveys`, `Submissions`, `SurveyDistributions`, `Forms`; writes `AuditLog`.
- **Errors/caveats**: throws `Forbidden: forms.create`; throws `Invalid template ID` if missing/NaN/0. Same as `deleteTemplate` but additionally removes `Submissions` where `formLegacyId === id`. Submissions cascade does not remove their `SubmissionValues`.

---

## goals.jsw

Backend module for managing initiative-scoped goals: CRUD, weighted scoring, optimistic-concurrency conflict capture, and progress-history timelines. All exported functions enforce the `goals.manage` permission via `getCurrentAccess()` (imported from `backend/asrs.jsw`) and throw `Error('Forbidden: goals.manage')` if the caller lacks it. Validation/business failures are returned as `{ error: string }` objects (not thrown). All Wix Data calls use `{ suppressAuth: true }`. Records are keyed by a numeric `legacyId` (not the Wix `_id`), assigned by scanning the collection for the current max + 1.

### listGoals

- **Signature**: `listGoals(initiativeId)`
- **Purpose**: Fetches all goals for one initiative, each decorated with a computed score and days-until-deadline, plus the weighted overall score.
- **Input**: `initiativeId` (required) — initiative `legacyId`; coerced via `Number()`.
- **Returns**: `{ goals: Array<goal & { initiativeName, score, daysUntilDeadline }>, overallScore: number, initiativeId: number }`. `score` is `computeGoalScore` rounded to 2 dp; `daysUntilDeadline` is `null` when no deadline; `overallScore` is the weight-weighted average (2 dp).
- **Permission**: `goals.manage`
- **Collections**: reads `Goals`, `Initiatives`.
- **Errors/caveats**: throws `Forbidden: goals.manage`; returns `{ error: 'Missing required parameter: initiativeId' }` if `initiativeId == null`. Returns empty `goals` and `overallScore: 0` for an initiative with no goals. `initiativeName` is `null` if the initiative is not found.

### listGoalInitiatives

- **Signature**: `listGoalInitiatives()`
- **Purpose**: Returns all initiatives (alphabetized) for populating the goals-page dropdown.
- **Input**: none.
- **Returns**: `{ initiatives: Array<{ initiative_id: number, initiative_name: string }> }`.
- **Permission**: `goals.manage`
- **Collections**: reads `Initiatives`.
- **Errors/caveats**: throws `Forbidden: goals.manage`. Returns `{ initiatives: [] }` when the collection is empty. Capped at 1000 rows.

### createGoal

- **Signature**: `createGoal(body)`
- **Purpose**: Creates a new goal under an initiative and records its initial progress snapshot.
- **Input**: `body` (required object, snake_case) — required: `initiative_id`, `goal_name`, `target_metric`, `target_value`, `weight`, `scoring_method`; optional: `description`, `current_value` (defaults 0), `deadline` (defaults null). `scoring_method` must be `'linear' | 'threshold' | 'binary'`. `weight` must be strictly `> 1` and `< 100`.
- **Returns**: `{ success: true, goal: <decorated goal> }` (decorated goal includes `score` and `daysUntilDeadline`).
- **Permission**: `goals.manage`
- **Collections**: reads `Initiatives`; writes `Goals`, `GoalProgressHistory`, `AuditLog`.
- **Errors/caveats**: throws `Forbidden: goals.manage`. Returns `{ error }` for missing required fields, invalid `scoring_method`, invalid `weight` (note: create uses the strict `>1 && <100` check), or `Initiative not found`. Sets `createdByUserLegacyId` from access context (null if absent). Emits a `goal.created` audit event.

### updateGoal

- **Signature**: `updateGoal(body)`
- **Purpose**: Patches an existing goal with an optimistic-concurrency check; on a version mismatch it records a conflict instead of overwriting.
- **Input**: `body` (required object) — required: `goal_id`; optional: `expected_updated_at` (concurrency token) plus any updatable fields in snake_case (`goal_name`, `description`, `target_metric`, `target_value`, `current_value`, `weight`, `scoring_method`, `deadline`) or camelCase `ALLOWED_FIELDS`. `weight` here uses the inclusive `>= 1 && <= 100` check.
- **Returns**: on success `{ success: true, goal: <decorated goal> }`. On conflict `{ error: <message>, conflict: true, conflict_id: number, goal: <decorated existing goal> }`.
- **Permission**: `goals.manage`
- **Collections**: reads `Goals`; writes `Goals` (on success), `GoalProgressHistory` (only when `current_value` changes), `GoalEditConflicts` (on conflict), `AuditLog`.
- **Errors/caveats**: throws `Forbidden: goals.manage`. Returns `{ error }` for missing `goal_id`, `Goal not found`, `No valid fields to update`, invalid `scoring_method`, or invalid `weight`. The version check is skipped when `expected_updated_at` is null/empty (last-write-wins). On mismatch it writes a `pending` `GoalEditConflicts` row capturing `proposedPatch` and `serverSnapshot`, emits `goal.conflict_detected`, and does NOT apply the update. Successful updates emit `goal.updated` with a per-field `changes` diff.

### deleteGoal

- **Signature**: `deleteGoal(goalId)`
- **Purpose**: Permanently removes a goal.
- **Input**: `goalId` (required) — goal `legacyId`.
- **Returns**: `{ success: true, message: 'Goal <goalId> deleted' }`.
- **Permission**: `goals.manage`
- **Collections**: reads `Goals`; writes `Goals` (remove), `AuditLog`.
- **Errors/caveats**: throws `Forbidden: goals.manage`. Returns `{ error: 'Missing required parameter: goalId' }` if `goalId == null`, or `{ error: 'Goal not found' }` if absent. Removal uses the record's Wix `_id` (looked up by `legacyId`). Does not cascade-delete `GoalProgressHistory`. Emits `goal.deleted`.

### getGoalHistory

- **Signature**: `getGoalHistory(initiativeId)`
- **Purpose**: Builds a per-day progress timeline (with weighted overall score) from progress-history snapshots for an initiative's goals.
- **Input**: `initiativeId` (required) — initiative `legacyId`.
- **Returns**: `{ initiative: { initiative_id, initiative_name }, timeline: Array<{ date: string, overallScore: number, targetScore: 100, goalBreakdown: Array<{ goal_id, goal_name, recorded_value, target_value, score, weight }> }>, totalSnapshots: number }`.
- **Permission**: `goals.manage`
- **Collections**: reads `Initiatives`, `GoalProgressHistory`, `Goals`.
- **Errors/caveats**: throws `Forbidden: goals.manage`. Returns `{ error }` for missing `initiativeId` or `Initiative not found`. Snapshots are grouped by calendar day (handles both ISO `T` and space-separated timestamps). Goal name/weight are enriched in-app from `Goals` (no Wix joins); `goal_name` is `null` and `weight` is `0` if the goal no longer exists (e.g. after deletion), which also excludes it from the daily weighted average. Returns empty `timeline` and `totalSnapshots: 0` when there is no history.

---

## budgets.jsw

Budget read/reporting and admin CRUD for initiative budgets. Imports `getCurrentAccess` from `backend/asrs.jsw` and uses `wix-data`. All queries run with `{ suppressAuth: true }`; write functions enforce the `budgets.manage` permission in app code. Legacy integer IDs (`legacyId`) are used as the primary join keys, not Wix `_id`.

### getBudgetDrilldown(initiativeId)

- **Signature**: `getBudgetDrilldown(initiativeId)`
- **Purpose**: Returns per-fiscal-year budgets plus recent change history for a single initiative.
- **Input**: `initiativeId` (required) — initiative `legacyId`, coerced via `Number()`.
- **Returns**: `{ budgets, history }` where `budgets` is an array of `{ budget_id, fiscal_year, department, personnel, equipment, operations, travel, personnel_spent, equipment_spent, operations_spent, travel_spent, total, total_spent, updated_at }` (sorted by fiscal year desc), and `history` is up to 20 rows of `{ history_id, fiscal_year, department, personnel, equipment, operations, travel, total, created_at, changed_by_name }`.
- **Permission**: none / read-only (no gate).
- **Collections**: reads `InitiativeBudgets`, `BudgetHistory`, `UserProfiles`.
- **Errors/caveats**: never throws on bad input — non-numeric `initiativeId` yields empty arrays. `changed_by_name` is built from `UserProfiles` first/last name and is `null` if unresolved. `total`/`total_spent` are computed in code; missing amounts default to 0.

### getBudgetPerformance({ fiscalYear, department })

- **Signature**: `getBudgetPerformance({ fiscalYear, department } = {})`
- **Purpose**: Lists all initiatives (LEFT-JOIN style) with their budgets grouped and summed, plus distinct filter options.
- **Input**: destructured object, all optional — `fiscalYear` (coerced to `Number`), `department` (exact match). Omitting the argument returns the full dataset.
- **Returns**: `{ fiscalYears, departments, initiatives }` where `fiscalYears` is a descending number array, `departments` a sorted string array, and `initiatives` an array of `{ initiative_id, initiative_name, description, budgets: [...], personnel, equipment, operations, travel, total, personnel_spent, equipment_spent, operations_spent, travel_spent, total_spent }` with per-initiative roll-up sums.
- **Permission**: none / read-only (no gate).
- **Collections**: reads `InitiativeBudgets` (twice — filtered list and full set for filter options) and `Initiatives`.
- **Errors/caveats**: never throws. `fiscalYears`/`departments` are always computed from the full unfiltered dataset. Initiatives with no budgets appear with empty `budgets` and zeroed totals. `limit(1000)` cap applies to each query.

### listBudgets({ initiativeId, fiscalYear, department })

- **Signature**: `listBudgets({ initiativeId, fiscalYear, department } = {})`
- **Purpose**: Admin flat list of budgets, optionally filtered and joined with initiative names.
- **Input**: destructured object, all optional — `initiativeId` and `fiscalYear` parsed as positive integers (falsy/invalid filters ignored); `department` matched case-insensitively in code.
- **Returns**: `{ success: true, budgets }` where each budget is the `shapeBudget` projection `{ budget_id, initiative_id, initiative_name, fiscal_year, department, personnel, equipment, operations, travel, created_at, updated_at }`, sorted by fiscal year desc, then department, then initiative name.
- **Permission**: none / read-only (no gate).
- **Collections**: reads `InitiativeBudgets` and `Initiatives` (name map).
- **Errors/caveats**: never throws. The `department` filter is applied in JS after fetch (Wix query only filters initiative/fiscalYear). `initiative_name` is `null` if unresolved. Spent values are not included in this projection.

### getBudgetHistory(budgetId)

- **Signature**: `getBudgetHistory(budgetId)`
- **Purpose**: Returns the full change history for one budget, with initiative names and changer emails.
- **Input**: `budgetId` (required) — parsed as a positive integer.
- **Returns**: `{ success: true, history }` where each row is `{ history_id, budget_id, initiative_id, initiative_name, fiscal_year, department, personnel, equipment, operations, travel, changed_by_user_id, changed_by_email, created_at }`, sorted by `createdAt` desc (up to 1000).
- **Permission**: none / read-only (no gate).
- **Collections**: reads `BudgetHistory`, `Initiatives` (name map), `UserProfiles` (email map).
- **Errors/caveats**: never throws — an invalid/missing `budgetId` returns `{ success: true, history: [] }`. `initiative_name`/`changed_by_email` are `null` when unresolved.

### createBudget(body)

- **Signature**: `createBudget(body = {})`
- **Purpose**: Inserts a new budget row and a matching history row.
- **Input**: `body` object — `initiativeId` (required, positive int), `fiscalYear` (required, positive int), `personnel`/`equipment`/`operations`/`travel` (required, non-negative numbers), `department` (optional string, defaults to `'General'`).
- **Returns**: on success `{ success: true, budget }` with the `shapeBudget` projection; on validation failure a `{ error, status }` object (no `success` flag).
- **Permission**: `budgets.manage` (enforced via `getCurrentAccess`).
- **Collections**: writes `InitiativeBudgets` and `BudgetHistory`; reads `InitiativeBudgets` (duplicate check), `Initiatives` (name).
- **Errors/caveats**: throws `Error('Forbidden: budgets.manage')` if the permission is missing. Returns status 400 for missing/invalid fields and 409 if a budget already exists for the same `(initiativeLegacyId, fiscalYear)` — uniqueness is enforced in app code, not the DB. New `legacyId` is computed via a max+1 scan (race-prone). `personnelSpent`/etc. initialize to 0. `changedByUserLegacyId` falls back to `null` if absent on the access object.

### updateBudget(body)

- **Signature**: `updateBudget(body = {})`
- **Purpose**: Updates an existing budget and appends a history row recording the new values.
- **Input**: `body` object — `budgetId` (required, positive int), plus the same fields as `createBudget`: `initiativeId`, `fiscalYear` (required positive ints), `personnel`/`equipment`/`operations`/`travel` (required non-negative numbers), `department` (optional, defaults `'General'`).
- **Returns**: on success `{ success: true, budget }` (`shapeBudget` projection); on failure a `{ error, status }` object.
- **Permission**: `budgets.manage` (enforced via `getCurrentAccess`).
- **Collections**: reads/writes `InitiativeBudgets`; reads it again for the duplicate check; writes `BudgetHistory`; reads `Initiatives` (name).
- **Errors/caveats**: throws `Error('Forbidden: budgets.manage')` without permission. Returns 400 for missing/invalid fields, 404 if the budget `legacyId` is not found, 409 on `(initiative, fiscalYear)` collision (excluding self). Preserves existing `*Spent` values and original `createdAt`; only sets a new `updatedAt`.

### deleteBudget(budgetId)

- **Signature**: `deleteBudget(budgetId)`
- **Purpose**: Deletes a budget and all of its dependent history rows.
- **Input**: `budgetId` (required) — budget `legacyId`, parsed as a positive integer.
- **Returns**: on success `{ success: true, budgetId }`; on failure a `{ error, status }` object.
- **Permission**: `budgets.manage` (enforced via `getCurrentAccess`).
- **Collections**: reads/removes `BudgetHistory`; reads/removes `InitiativeBudgets`.
- **Errors/caveats**: throws `Error('Forbidden: budgets.manage')` without permission. Returns 400 if `budgetId` is missing/invalid, 404 if not found. Cascade delete is manual — history rows are removed one-by-one (no transaction), so a partial failure can orphan data.

---

## trends.jsw

Backend module for managing trend records associated with initiatives. Reads/writes the **`Trends`** Wix Data collection. All data operations run with `{ suppressAuth: true }`; write operations are gated by `getCurrentAccess()` from `backend/asrs.jsw`. Every returned trend is shaped by the internal `mapTrend` helper:

```
{ _id, legacyId, initiativeLegacyId, trendId, trendKey, reportId,
  attributes, direction, magnitude, timePeriod,
  enabledDisplay, enabledCalc, description }
```

Note: `trendId` and `trendKey` both mirror the stored `trendKey` field; `enabledDisplay`/`enabledCalc` are coerced to booleans.

### listTrends

- **Signature**: `listTrends(initiativeLegacyId)`
- **Purpose**: Lists display-enabled trends for a given initiative.
- **Input**: `initiativeLegacyId` (required) — coerced via `Number()`.
- **Returns**: `{ trends: [mappedTrend, ...] }` (up to 1000 items; empty array if none).
- **Permission**: none / read-only (ungated; source `reporting.view` gate dropped here).
- **Collections**: reads `Trends`.
- **Errors/caveats**: never throws on empty result; filters to `enabledDisplay === true` and matching `initiativeLegacyId`.

### listAllTrends

- **Signature**: `listAllTrends(initiativeLegacyId)`
- **Purpose**: Lists all trends for an initiative regardless of the display flag.
- **Input**: `initiativeLegacyId` (required) — coerced via `Number()`.
- **Returns**: `{ trends: [mappedTrend, ...] }` (up to 1000 items; empty array if none).
- **Permission**: none / read-only (ungated).
- **Collections**: reads `Trends`.
- **Errors/caveats**: no `enabledDisplay` filter, so it includes hidden trends; never throws on empty result.

### getTrend

- **Signature**: `getTrend(legacyId)`
- **Purpose**: Fetches a single trend by its `legacyId`.
- **Input**: `legacyId` (required) — looked up via `findByLegacyId`, coerced via `Number()`.
- **Returns**: a single mapped trend object.
- **Permission**: none / read-only (ungated).
- **Collections**: reads `Trends`.
- **Errors/caveats**: throws `Error('Trend not found')` if no matching row.

### createTrend

- **Signature**: `createTrend(data)`
- **Purpose**: Creates a new trend with an auto-assigned `legacyId`.
- **Input**: `data` object (required). Recognized fields (all optional within the object): `initiativeLegacyId`, `trendKey` (falls back to `trendId`), `reportId`, `attributes`, `direction`, `magnitude`, `timePeriod`, `enabledDisplay`, `enabledCalc`, `description`. `initiativeLegacyId` and `reportId` are `Number()`-coerced; the boolean flags default to `true` when omitted; other unset fields default to `null`.
- **Returns**: the mapped, newly inserted trend object.
- **Permission**: `reporting.view` (via `getCurrentAccess`).
- **Collections**: reads `Trends` (to compute `nextLegacyId` = max `legacyId` + 1), writes `Trends` (insert).
- **Errors/caveats**: throws `Error('Forbidden: reporting.view')` if the caller lacks the permission; first `legacyId` on an empty collection is `1`.

### updateTrend

- **Signature**: `updateTrend(legacyId, patch)`
- **Purpose**: Partially updates an existing trend identified by `legacyId`.
- **Input**: `legacyId` (required) for lookup; `patch` (required) object whose present keys are applied. Honored keys: `initiativeLegacyId`, `trendKey`, `trendId` (also writes `trendKey`), `reportId`, `attributes`, `direction`, `magnitude`, `timePeriod`, `enabledDisplay`, `enabledCalc`, `description`. Only keys actually present (`'key' in patch`) are changed; `initiativeLegacyId`/`reportId` are `Number()`-coerced (null-safe), the boolean flags are coerced via `!!`.
- **Returns**: the mapped, updated trend object.
- **Permission**: `reporting.view`.
- **Collections**: reads `Trends` (lookup), writes `Trends` (update).
- **Errors/caveats**: throws `Error('Forbidden: reporting.view')` without permission and `Error('Trend not found')` if the `legacyId` does not exist. Passing both `trendKey` and `trendId` lets `trendId` win (applied last).

### deleteTrend

- **Signature**: `deleteTrend(legacyId)`
- **Purpose**: Deletes the trend identified by `legacyId`.
- **Input**: `legacyId` (required) — looked up via `findByLegacyId`.
- **Returns**: `{ success: true, legacyId: Number(legacyId) }`.
- **Permission**: `reporting.view`.
- **Collections**: reads `Trends` (lookup), writes `Trends` (remove by `_id`).
- **Errors/caveats**: throws `Error('Forbidden: reporting.view')` without permission and `Error('Trend not found')` if the row does not exist.

---

## admin.jsw

Wix Velo classic backend web module. All Wix Data calls use `{ suppressAuth: true }`; permissions are enforced via the internal `requirePermission(key)` helper, which calls `getCurrentAccess()` (from `backend/asrs.jsw`) and throws `Forbidden: <key>` if the key is absent. There are no SQL joins — related names are resolved with separate `legacyId` lookups. New `legacyId` values are minted by `nextLegacyId()` (max existing + 1). Most write functions also append a non-fatal `AuditLog` row via `logAudit()` (failures are swallowed and logged to console, never thrown).

### listRoles
- **Signature**: `listRoles()`
- **Purpose**: Lists all roles with their permission keys and assigned-user counts.
- **Input**: none.
- **Returns**: `{ roles: Array<{ type, is_system, permissions: string[], user_count }>, allPermissions: Array<{ legacyId, key, label }> }`. `roles` is the union of system roles plus any role referenced by RolePermissions/UserProfiles; `allPermissions` is sorted by `legacyId`.
- **Permission**: `users.manage`
- **Collections**: reads `RolePermissions`, `Permissions`, `UserProfiles`.
- **Errors/caveats**: throws `Forbidden: users.manage`. System roles (`admin`, `staff`, `public`) always appear even with zero users.

### createRole
- **Signature**: `createRole({ name, permissions })`
- **Purpose**: Creates a new non-system role and assigns it valid permission keys.
- **Input**: `name` (string, required) — normalized to lowercase/underscores; `permissions` (string[], optional).
- **Returns**: `{ success: true, role: { type, is_system: false, permissions: string[], user_count: 0 } }`. `role.permissions` lists only the keys that were actually assigned.
- **Permission**: `users.manage`
- **Collections**: reads `RolePermissions`, `UserProfiles`, `Permissions`; writes `RolePermissions`, `AuditLog`.
- **Errors/caveats**: throws on missing name (`Role name is required`), a system-role name, or a duplicate role name. Permission keys not present in `Permissions` are silently skipped.

### updateRole
- **Signature**: `updateRole({ role, permissions, name })`
- **Purpose**: Replaces a role's permission set and optionally renames a non-system role.
- **Input**: `role` (string, required) — current role name/identity; `permissions` (string[], optional) — full replacement set; `name` (string, optional) — new name for a non-system role.
- **Returns**: `{ success: true, message: 'Role updated' }`.
- **Permission**: `users.manage`
- **Collections**: reads/writes `RolePermissions`, `UserProfiles`; reads `Permissions`; writes `AuditLog`.
- **Errors/caveats**: throws if `role` missing, if removing `users.manage` from `admin`, if renaming a system role, or if the new name conflicts. On rename, all matching `RolePermissions` and `UserProfiles` rows are re-pointed to the new name. Permission keys not in `Permissions` are skipped; passing `permissions` deletes the existing set first.

### deleteRole
- **Signature**: `deleteRole(role)`
- **Purpose**: Deletes a non-system role that has no assigned users.
- **Input**: `role` (string, required).
- **Returns**: `{ success: true, message: 'Role deleted' }`.
- **Permission**: `users.manage`
- **Collections**: reads/writes `RolePermissions`; reads `UserProfiles` (count); writes `AuditLog`.
- **Errors/caveats**: throws if `role` missing, if it is a system role, or if any users are still assigned (`Cannot delete role: N user(s)...`).

### searchAuditLog
- **Signature**: `searchAuditLog(opts)`
- **Purpose**: Free-text/date-range search of the audit log with paging, or a full CSV export.
- **Input**: `opts` object, all optional — `q` (string, matches userEmail/event/targetType/targetId), `dateFrom`/`dateTo` (ISO or `YYYY-MM-DD`; date-only `dateTo` is extended to end-of-day), `limit` (default 50, capped 1000), `offset` (default 0), `exportCsv` (boolean).
- **Returns**: normally `{ success: true, total, rows: Array<AuditLog> }` (descending `createdAt`). When `exportCsv === true`: `{ csv: string, filename: string }`.
- **Permission**: `audit.view`
- **Collections**: reads `AuditLog`.
- **Errors/caveats**: throws `Forbidden: audit.view`. CSV export pages through all matching rows (ignores `limit`/`offset`); cells are CSV-escaped and `payload` is JSON-stringified.

### getAuditLog
- **Signature**: `getAuditLog(opts)`
- **Purpose**: Returns a page of audit-log entries with structured filters and pagination metadata.
- **Input**: `opts` object, all optional — `page` (default 1, min 1), `limit` (default 50, clamped 1–200), `action` (matched as `event` ending with `.<action>`), `entity` (exact `targetType`), `startDate`/`endDate` (date-only `endDate` extended to end-of-day), `search` (matches event/userEmail/targetType/reasonText).
- **Returns**: `{ entries: Array<AuditLog>, pagination: { page, limit, total, totalPages } }`.
- **Permission**: `audit.view`
- **Collections**: reads `AuditLog`.
- **Errors/caveats**: throws `Forbidden: audit.view`.

### listUsers
- **Signature**: `listUsers()`
- **Purpose**: Lists admin/staff/public user profiles ordered by role rank then last/first name.
- **Input**: none.
- **Returns**: `{ success: true, users: Array<{ legacyId, memberId, first_name, last_name, email, phone_number, user_type }>, total }`.
- **Permission**: `users.manage`
- **Collections**: reads `UserProfiles`.
- **Errors/caveats**: throws `Forbidden: users.manage`. Only roles in `['public','staff','admin']` are returned; profiles with custom roles are filtered out.

### createUser
- **Signature**: `createUser(body)`
- **Purpose**: Persists a UserProfiles mirror record with a role (Wix Members handles auth/invite/verification separately).
- **Input**: `body` — `first_name`, `last_name`, `email`, `user_type` (all required); `phone_number` (optional, digits stripped); `memberId` (optional).
- **Returns**: `{ success: true, message, user: { legacyId, first_name, last_name, email, user_type } }`.
- **Permission**: `users.manage`
- **Collections**: reads `RolePermissions`, `UserProfiles`; writes `UserProfiles`, `AuditLog`.
- **Errors/caveats**: throws on missing required fields, invalid email format, an unknown non-system role, a phone that is not exactly 10 digits, or a duplicate email. Does not create a Wix member or send an invite — profile mirror only.

### updateUserRole
- **Signature**: `updateUserRole({ legacyId, new_role })`
- **Purpose**: Changes a user profile's role.
- **Input**: `legacyId` (number, required), `new_role` (string, required).
- **Returns**: `{ success: true, message: 'User role updated to <new_role>' }`.
- **Permission**: `users.manage`
- **Collections**: reads `RolePermissions`, `UserProfiles`; writes `UserProfiles`, `AuditLog`.
- **Errors/caveats**: throws on missing args, unknown non-system role, user not found, or self-demotion (changing your own account away from `admin`).

### deleteUser
- **Signature**: `deleteUser(legacyId)`
- **Purpose**: Deletes a user profile mirror record.
- **Input**: `legacyId` (number, required).
- **Returns**: `{ success: true, message: 'User deleted successfully' }`.
- **Permission**: `users.manage`
- **Collections**: reads/writes `UserProfiles`; writes `AuditLog`.
- **Errors/caveats**: throws on missing `legacyId`, user not found, or attempting to delete your own account. Removes the profile only, not the underlying Wix member.

### getMyProfile
- **Signature**: `getMyProfile()`
- **Purpose**: Returns the signed-in member's profile plus their submission history.
- **Input**: none (identity from `getCurrentAccess()`).
- **Returns**: `{ user: { legacyId, memberId, first_name, last_name, email, phone_number, user_type }, submissions: Array<{ legacyId, submitted_at, initiative_name }> }` (submissions newest-first).
- **Permission**: none / read-only — requires only an authenticated member (throws `Not authenticated` otherwise), not a permission key.
- **Collections**: reads `UserProfiles`, `Submissions`, `Initiatives`.
- **Errors/caveats**: throws `Not authenticated` if no member/email, or `User not found` if no matching profile. Profile resolved by `legacyId`, falling back to email. Initiative names resolved per-submission via cached `legacyId` lookups.

### updateMyProfile
- **Signature**: `updateMyProfile(body)`
- **Purpose**: Updates the signed-in member's own name, email, and phone in the profile mirror.
- **Input**: `body` — `first_name`, `last_name`, `email` (all required); `phone_number` (optional, digits stripped).
- **Returns**: `{ success: true, user: { legacyId, first_name, last_name, email, phone_number, user_type } }`.
- **Permission**: none / read-only gate — requires an authenticated member only (no permission key).
- **Collections**: reads/writes `UserProfiles`.
- **Errors/caveats**: throws `Not authenticated`, on missing required fields, invalid email, a phone that is not 10 digits, `User not found`, or an email already used by another account. Does not change password or profile picture — those are Wix Members APIs and out of scope here.

### deleteMyProfile
- **Signature**: `deleteMyProfile()`
- **Purpose**: Deletes the signed-in member's own profile, guarding the last-admin case.
- **Input**: none.
- **Returns**: `{ success: true, message: 'Account deleted.' }`.
- **Permission**: none / read-only gate — requires an authenticated member only (no permission key).
- **Collections**: reads/removes `UserProfiles`.
- **Errors/caveats**: throws `Not authenticated`, `User not found`, or — when the caller holds `users.manage` and is the only admin — `Cannot delete the only admin account...`. Removes the profile mirror only, not the Wix member.

### listCategories
- **Signature**: `listCategories()`
- **Purpose**: Lists all categories, newest first.
- **Input**: none.
- **Returns**: `{ success: true, categories: Array<Category>, total }` (descending `createdAt`).
- **Permission**: `initiatives.manage`
- **Collections**: reads `Categories`.
- **Errors/caveats**: throws `Forbidden: initiatives.manage`.

### createCategory
- **Signature**: `createCategory(body)`
- **Purpose**: Creates a category, enforcing a max of 7 and a unique name.
- **Input**: `body` — `category_name` (string, required, trimmed); `description` (string, optional).
- **Returns**: `{ success: true, category: <inserted Category> }`.
- **Permission**: `initiatives.manage`
- **Collections**: reads/writes `Categories`; writes `AuditLog`.
- **Errors/caveats**: throws on missing `category_name`, when the count is already at `MAX_CATEGORIES` (7), or on a duplicate `categoryName`.

### listInitiativeCategories
- **Signature**: `listInitiativeCategories(filter)`
- **Purpose**: Lists initiative↔category links with initiative and category names resolved.
- **Input**: `filter` (optional) — `initiativeLegacyId` (number) or `categoryLegacyId` (number); if both given, `initiativeLegacyId` wins.
- **Returns**: `{ success: true, relationships: Array<link & { initiative_name, category_name }>, total }` (descending `addedAt`).
- **Permission**: `initiatives.manage`
- **Collections**: reads `InitiativeCategories`, `Initiatives`, `Categories`.
- **Errors/caveats**: throws `Forbidden: initiatives.manage`. Names are resolved with cached per-id lookups; unresolved names come back as `null`.

### linkInitiativeCategory
- **Signature**: `linkInitiativeCategory({ initiativeLegacyId, categoryLegacyId })`
- **Purpose**: Links an initiative to a category.
- **Input**: `initiativeLegacyId` (number, required), `categoryLegacyId` (number, required).
- **Returns**: `{ success: true, message: 'Initiative added to category', initiativeCategoryLegacyId }`.
- **Permission**: `initiatives.manage`
- **Collections**: reads `Initiatives`, `Categories`, `InitiativeCategories`; writes `InitiativeCategories`.
- **Errors/caveats**: throws on missing ids, initiative not found, category not found, or an existing duplicate link (uniqueness enforced in code, not by the DB). No audit entry is written.

### unlinkInitiativeCategory
- **Signature**: `unlinkInitiativeCategory({ initiativeLegacyId, categoryLegacyId })`
- **Purpose**: Removes the link between an initiative and a category.
- **Input**: `initiativeLegacyId` (number, required), `categoryLegacyId` (number, required).
- **Returns**: `{ success: true, message: 'Initiative removed from category' }`.
- **Permission**: `initiatives.manage`
- **Collections**: reads/removes `InitiativeCategories`.
- **Errors/caveats**: throws on missing ids or `Relationship not found`. Removes all matching rows. No audit entry is written.

### getSettings
- **Signature**: `getSettings()`
- **Purpose**: Returns masked OpenAI configuration status.
- **Input**: none.
- **Returns**: `{ openai_configured: boolean, openai_source: 'database' | 'none', openai_key_hint: string | null }` (hint is `sk-...<last 4>`).
- **Permission**: `users.manage` (the original `admin.manage` was remapped to `users.manage`).
- **Collections**: reads `AppSettings`.
- **Errors/caveats**: throws `Forbidden: users.manage`. The key is located by scanning all `AppSettings` rows for `value.settingKey === 'openai_api_key'`. For real OpenAI calls, `wix-secrets-backend` is recommended over this storage.

### updateSettings
- **Signature**: `updateSettings(body)`
- **Purpose**: Updates app settings — currently the OpenAI API key (set, update, or clear).
- **Input**: `body` — `openai_api_key` (string, optional). A non-empty value upserts the key; an empty string removes the stored row; omitting the field is a no-op.
- **Returns**: `{ success: true }`.
- **Permission**: `users.manage`
- **Collections**: reads/writes/removes `AppSettings`.
- **Errors/caveats**: throws `Forbidden: users.manage`. Stores the raw key in plaintext inside the `AppSettings` row's `value` object (`{ settingKey, raw }`); `wix-secrets-backend` is the recommended store per the module caveats. No audit entry is written.

---

## fields.jsw

Manages field definitions and their select/multiselect options. Imports `getCurrentAccess` from `backend/asrs.jsw`. All Wix Data calls use `{ suppressAuth: true }`. Valid field types: `text, number, date, boolean, select, multiselect, rating, json, yesno`. Valid scopes: `common, initiative_specific, staff_only`. Mutating functions write a best-effort `AuditLog` entry (failures swallowed).

### getFields

- **Signature**: `getFields()`
- **Purpose**: Returns all fields grouped by scope, each enriched with its options and owning initiative name.
- **Input**: none.
- **Returns**: `{ common: Field[], initiative_specific: Field[], staff_only: Field[] }`, where each `Field` is `{ legacyId, fieldKey, fieldLabel, fieldType, scope, initiativeLegacyId, isFilterable, isRequiredDefault, validationRules, initiativeName, fieldOptions: [{ optionValue, displayLabel, displayOrder }] }`.
- **Permission**: `forms.create`.
- **Collections**: reads `Fields`, `Initiatives`, `FieldOptions`.
- **Errors/caveats**: throws `Forbidden: forms.create` if lacking permission. Initiative names resolved via a separate `Initiatives` query keyed by `legacyId` (no DB join); options fetched per-field in a loop (N+1). Empty collection returns three empty arrays.

### createField

- **Signature**: `createField(body)`
- **Purpose**: Creates a new field definition plus its options.
- **Input**: `body` (required object) `{ fieldKey, fieldLabel, fieldType, scope, initiativeLegacyId?, options?: [{ value, label? }], validationRules?, isFilterable? }`. `fieldKey, fieldLabel, fieldType, scope` are required; `initiativeLegacyId` required only when `scope === 'initiative_specific'`. On insert `isRequiredDefault` is forced to `false`.
- **Returns**: the created `Field` shape (same as `getFields` items) including `fieldOptions`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads/writes `Fields`, `FieldOptions`; reads `Initiatives`; writes `AuditLog` (`field.created`).
- **Errors/caveats**: throws `Forbidden: initiatives.manage`; `Missing required fields...`; `Invalid fieldType...`; `Invalid scope...`; `initiativeLegacyId is required when scope is initiative_specific`; `Field with key '<key>' already exists` (duplicate `fieldKey`). `legacyId`s assigned by sequential max-lookup (`nextLegacyId`), so not concurrency-safe. Each option's `displayLabel` defaults to its `value`, `displayOrder` = array index.

### updateField

- **Signature**: `updateField(fieldLegacyId, body)`
- **Purpose**: Partially updates a field and optionally replaces its full option set.
- **Input**: `fieldLegacyId` (required, coerced via `Number`); `body` (partial) `{ fieldLabel?, fieldType?, scope?, initiativeLegacyId?, isFilterable?, validationRules?, options? }`. Only keys present in `body` (`!== undefined`) are applied. If `options` is an array, ALL existing options for the field are deleted and replaced.
- **Returns**: the updated `Field` shape including `fieldOptions`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads/writes `Fields`, `FieldOptions`; reads `Initiatives`; writes `AuditLog` (`field.updated`).
- **Errors/caveats**: throws `Forbidden: initiatives.manage`; `Missing or invalid fieldLegacyId` (0/NaN); `Field not found`; `Invalid fieldType...`; `Invalid scope...`; `initiativeLegacyId is required when scope is initiative_specific` (note: only triggers when `initiativeLegacyId === null` explicitly, not when omitted). Passing `options: []` wipes all options.

### patchField

- **Signature**: `patchField(fieldLegacyId, body)`
- **Purpose**: Alias to `updateField` for parity (original route exposes no PATCH handler).
- **Input**: same as `updateField`.
- **Returns**: same as `updateField`.
- **Permission**: `initiatives.manage` (delegated to `updateField`).
- **Collections**: same as `updateField`.
- **Errors/caveats**: identical to `updateField`; pure pass-through.

### deleteField

- **Signature**: `deleteField(fieldLegacyId)`
- **Purpose**: Deletes a field and its orphaned options, refusing if the field is referenced by any form.
- **Input**: `fieldLegacyId` (required, coerced via `Number`).
- **Returns**: `{ success: true, fieldLegacyId: <number> }`.
- **Permission**: `initiatives.manage`.
- **Collections**: reads `FormFields` (count) and `FieldOptions`; removes from `Fields` and `FieldOptions`; writes `AuditLog` (`field.deleted`).
- **Errors/caveats**: throws `Forbidden: initiatives.manage`; `Missing or invalid fieldLegacyId`; `Field not found`; `Field is in use` (thrown error carries `.usageCount`) when any `FormFields` row references the field. On success removes the `Fields` record then cleans up remaining `FieldOptions`.

---

## conflicts.jsw

Backend module for managing goal-edit conflict records (optimistic-concurrency failures on `Goals`). All exported functions are gated by the `conflicts.manage` permission via `getCurrentAccess()` from `backend/asrs.jsw`. All Wix Data calls use `{ suppressAuth: true }`. Helper functions (`normalizePatch`, `findByLegacyId`, `nextLegacyId`, `writeAudit`, `performGoalUpdate`, etc.) are internal and not exported.

Records are addressed by an integer `legacyId` (not the Wix `_id`). `nextLegacyId` derives the next id by querying the max existing `legacyId` per collection. Patches are normalized through `normalizePatch`, which maps legacy snake_case keys to camelCase and filters to the allowed Goals fields: `goalName`, `description`, `targetMetric`, `targetValue`, `currentValue`, `weight`, `scoringMethod`, `deadline`.

### listConflicts

- **Signature**: `listConflicts(options = {})`
- **Purpose**: Lists conflict records (default: pending), enriched with the owning initiative's name, or returns just a pending count for a nav badge.
- **Input**: `options` (optional object):
  - `pendingCount` (optional bool) — when truthy, short-circuits to return only the count.
  - `status` (optional string, default `'pending'`) — `'all'` lists every status; any other value filters `status === value`.
  - `limit` (optional number, default 50, capped at 200).
- **Returns**: When `pendingCount` truthy: `{ pendingCount: number }`. Otherwise `{ conflicts: [ ...conflictRow, initiativeName: string|null, proposedPatch: object, serverSnapshot: object ] }`, sorted by `createdAt` descending. `initiativeName` is resolved per distinct `initiativeLegacyId`; `proposedPatch`/`serverSnapshot` default to `{}`.
- **Permission**: `conflicts.manage`
- **Collections**: Reads `GoalEditConflicts` and `Initiatives` (name lookup by `legacyId`, no joins).
- **Errors/caveats**: Throws `Error('Forbidden: conflicts.manage')` if unauthorized. Empty result returns `{ conflicts: [] }`. Initiative names are looked up individually (one query per distinct initiative); missing initiatives yield `initiativeName: null`.

### getConflicts

- **Signature**: `getConflicts(options = {})`
- **Purpose**: Backward-compatible alias that delegates directly to `listConflicts`.
- **Input**: `options` — identical shape to `listConflicts`.
- **Returns**: Identical to `listConflicts`.
- **Permission**: `conflicts.manage` (enforced inside the delegated `listConflicts`).
- **Collections**: Same as `listConflicts` (`GoalEditConflicts`, `Initiatives`).
- **Errors/caveats**: Same as `listConflicts`.

### resolveConflict

- **Signature**: `resolveConflict(params = {})`
- **Purpose**: Resolves a pending conflict by either applying its proposed patch to the goal or rejecting it.
- **Input**: `params` object:
  - `conflictLegacyId` or `conflict_id` (required; one of the two — the legacy id of the conflict).
  - `action` (required string) — must be `'apply'` or `'reject'`.
- **Returns**: On reject: `{ ok: true, success: true, resolution: 'rejected_proposal' }`. On apply success: `{ ok: true, success: true, resolution: 'applied_proposal', goalLegacyId }`. On failure: a plain object `{ ok: false, status, error }` (statuses: 400 missing/invalid params, 404 not found, 409 already resolved, 500 invalid stored payload, 410 goal no longer exists, 400 patch-update error).
- **Permission**: `conflicts.manage`
- **Collections**: Reads/writes `GoalEditConflicts`; on apply reads/updates `Goals` (via `performGoalUpdate`) and may insert into `GoalProgressHistory` (when `currentValue` changes); writes `AuditLog` (best-effort).
- **Errors/caveats**: Throws `Error('Forbidden: conflicts.manage')` if unauthorized; all other error conditions return `{ ok: false, ... }` rather than throwing. Only pending conflicts can be resolved. If the target goal is missing, the conflict is closed as `rejected_proposal` and a 410 is returned (no goal change). The stored `proposedPatch` is normalized (snake_case accepted) and filtered to allowed fields before applying; weight must be 1–100 and `scoringMethod` one of `linear`/`threshold`/`binary` or the apply fails with status 400.

### createConflict

- **Signature**: `createConflict(params = {})`
- **Purpose**: Persists a new pending conflict record (the portable equivalent of the optimistic-concurrency failure that the original Next.js route created elsewhere).
- **Input**: `params` object:
  - `goalLegacyId` (required) — coerced to Number.
  - `initiativeLegacyId` (required) — coerced to Number.
  - `expectedUpdatedAt` (optional) — defaults to `null`.
  - `detectedServerUpdatedAt` (optional) — defaults to `null`.
  - `proposedPatch` (optional object) — normalized via `normalizePatch`.
  - `serverSnapshot` (optional object) — defaults to `{}`.
  - `submitterEmail` (optional) — defaults to the caller's email.
- **Returns**: On success `{ ok: true, success: true, conflict: <insertedRow> }` (inserted row has `status: 'pending'`, `resolution: null`, generated `legacyId`, `createdAt`, etc.). On missing required ids: `{ ok: false, status: 400, error }`.
- **Permission**: `conflicts.manage`
- **Collections**: Inserts into `GoalEditConflicts`; writes `AuditLog` (best-effort).
- **Errors/caveats**: Throws `Error('Forbidden: conflicts.manage')` if unauthorized; missing `goalLegacyId`/`initiativeLegacyId` returns a 400 object rather than throwing. No validation that the referenced goal/initiative actually exists.

### updateConflict

- **Signature**: `updateConflict(params = {})`
- **Purpose**: Revises mutable fields of a still-pending conflict (e.g. amend the proposed patch before resolution). Not present in the original route.
- **Input**: `params` object:
  - `conflictLegacyId` (required).
  - `proposedPatch` (optional object) — if provided, normalized via `normalizePatch`.
  - `serverSnapshot` (optional object) — if provided, defaults to `{}` when falsy.
  - `submitterEmail` (optional).
- **Returns**: On success `{ ok: true, success: true, conflict: <updatedRow> }`. On failure: `{ ok: false, status, error }` (400 missing id, 404 not found, 409 already resolved).
- **Permission**: `conflicts.manage`
- **Collections**: Reads/updates `GoalEditConflicts`; writes `AuditLog` (best-effort).
- **Errors/caveats**: Throws `Error('Forbidden: conflicts.manage')` if unauthorized; other errors return `{ ok: false, ... }`. Only pending conflicts may be updated. Only the three named fields are mutable; all others are carried through unchanged.

### deleteConflict

- **Signature**: `deleteConflict(params = {})`
- **Purpose**: Hard-deletes a conflict record by `legacyId`. Not present in the original route.
- **Input**: `params` object:
  - `conflictLegacyId` (required).
- **Returns**: On success `{ ok: true, success: true, deletedLegacyId: Number(conflictLegacyId) }`. On failure: `{ ok: false, status, error }` (400 missing id, 404 not found).
- **Permission**: `conflicts.manage`
- **Collections**: Reads then removes from `GoalEditConflicts` (removal keyed on the row's `_id`); writes `AuditLog` (best-effort).
- **Errors/caveats**: Throws `Error('Forbidden: conflicts.manage')` if unauthorized; other errors return `{ ok: false, ... }`. Hard delete — irreversible, no status check (resolved conflicts can also be deleted).

---

## categoriesAdmin.jsw

Backend module ported from TM17_ASRS Next.js routes `categories/[id]` (GET/PUT/DELETE) and `categories/[id]/reassign` (POST). All operations are gated on the `initiatives.manage` permission via `getCurrentAccess` (from `asrs.jsw`), enforced by the internal `requireManage()` helper which throws `Error('Forbidden: initiatives.manage')` when the caller lacks it. All `wix-data` calls run backend-only with `{ suppressAuth: true }`. Records are addressed by `legacyId` (not Wix `_id`). Audit writes are best-effort via the internal `writeAudit()` helper, which never throws.

### getCategory

- **Signature**: `getCategory(id)`
- **Purpose**: Fetch a single category by its legacyId.
- **Input**: `id` (required) — category legacyId; coerced via `Number(id)`.
- **Returns**: `{ success: true, category: <full Wix Categories record incl. _id> }`
- **Permission**: `initiatives.manage`
- **Collections**: reads `Categories`.
- **Errors/caveats**: throws `Error('Category not found')` if no matching record; throws `Error('Forbidden: initiatives.manage')` if ungranted. Read-only — writes no audit entry.

### updateCategory

- **Signature**: `updateCategory(id, body)`
- **Purpose**: Update a category's name and/or description (partial update — only provided fields change).
- **Input**: `id` (required) — category legacyId. `body` (optional, defaults to `{}`) — `{ category_name?: string, description?: string }`. `category_name` and `description` are trimmed; an empty/whitespace `description` becomes `null`. Fields omitted (`undefined`) are left unchanged.
- **Returns**: `{ success: true, category: <updated Wix Categories record> }`
- **Permission**: `initiatives.manage`
- **Collections**: reads/writes `Categories`; best-effort writes `AuditLog` (event `category.updated`).
- **Errors/caveats**: throws `Error('Category not found')`; throws `Error('Category with this name already exists')` when the (changed) name collides with another category. Update spreads the existing record to preserve `_id` and other fields; sets `updatedAt`. Audit payload records field-level `{ from, to }` changes.

### deleteCategory

- **Signature**: `deleteCategory(id)`
- **Purpose**: Delete a category, refusing if any initiatives are still linked to it.
- **Input**: `id` (required) — category legacyId; coerced via `Number(id)`.
- **Returns**: `{ success: true, message: 'Category "<name>" deleted successfully' }`
- **Permission**: `initiatives.manage`
- **Collections**: reads `Categories`, `InitiativeCategories`, `Initiatives`; writes (removes from) `Categories`; best-effort writes `AuditLog` (event `category.deleted`).
- **Errors/caveats**: throws `Error('Category not found')`; if linked initiatives exist, throws `Error('Category has linked initiatives')` with an attached `err.linked` array of `{ initiative_id, initiative_name }` (name is `null` if the initiative record is missing). Link lookup is capped at 1000 rows and resolves each initiative name with a per-link query (N+1).

### reassignCategory

- **Signature**: `reassignCategory(id, body)`
- **Purpose**: Move all initiative-category links from the source category to a target category (skipping duplicates), then delete the source category.
- **Input**: `id` (required) — source category legacyId. `body` (required in practice) — `{ reassign_to_category_id: number }` (target legacyId).
- **Returns**: `{ success: true, message: 'Reassigned <n> initiatives and deleted category' }`
- **Permission**: `initiatives.manage`
- **Collections**: reads `Categories`, `InitiativeCategories`; writes (inserts/removes) `InitiativeCategories`; writes (removes from) `Categories`; best-effort writes `AuditLog` (events `category.reassigned` then `category.deleted`).
- **Errors/caveats**: throws `Error('Invalid reassign_to_category_id')` if the target is falsy, NaN, or equal to the source id; throws `Error('Source category not found')` / `Error('Target category not found')`. Implements SQL "INSERT OR IGNORE" semantics by checking existing target links via a `Set` before inserting; new link `legacyId`s are assigned from a monotonic cursor starting at `nextLegacyId('InitiativeCategories')`. The `reassigned` count increments for every source link (including skipped duplicates). Source links are queried/removed with a 1000-row cap; deletes/inserts are sequential (no transaction).

---

## importData.jsw

Velo classic backend module ported from TM17_ASRS `admin/import/route.js` + `lib/import-batch.js`. File-upload (multipart) is not portable to Velo, so callers pass either an already-parsed `rows[]` array OR `fileContent` (string) + `fileType` (`'csv'` | `'json'`), parsed by an internal CSV/JSON parser. Mutating operations enforce the `import.manage` permission via `getCurrentAccess`. `MAX_ROWS` is 5000. Importable "tables" are logical keys mapped to Velo collections: `initiative`→`Initiatives`, `category`→`Categories`, `field`→`Fields`, `field_options`→`FieldOptions`, `submission`→`Submissions`, `submission_value`→`SubmissionValues`.

### getImportSchemas

- **Signature**: `getImportSchemas()`
- **Purpose**: Lists every importable table with its label, target collection, and column schema (the GET equivalent).
- **Input**: none.
- **Returns**: `{ success: true, tables: [{ name, label, collection, columns: [{ name, type, required, values }] }] }`. `values` is the enum value list or `null`.
- **Permission**: `import.manage`.
- **Collections**: none (returns static schema metadata only).
- **Errors/caveats**: Throws `Forbidden: import.manage` if the caller lacks the permission. Pure metadata; reads no data.

### previewImport

- **Signature**: `previewImport(params = {})` where `params = { table, rows?, fileContent?, fileType?, conflictMode }`
- **Purpose**: Auto-maps file columns to schema columns and returns a preview plus a stable `previewToken` (the POST `action='preview'` equivalent).
- **Input**:
  - `table` (required) — one of the logical table keys.
  - `conflictMode` (required) — `'skip'`, `'fail'`, or `'upsert'`.
  - Row source (required, one of): `rows` (non-empty array of objects) OR `fileContent` (non-empty string) + `fileType` (`'csv'`|`'json'`).
- **Returns**: `{ success: true, fileColumns: string[], dbColumns: [{ name, type, required }], autoMapping: { [fileCol]: importCol|'__skip__' }, previewRows: object[] (first 10 raw rows), totalRows: number, previewToken: string }`. `autoMapping` maps a file header to a schema column only on exact name match, else `'__skip__'`.
- **Permission**: `import.manage`.
- **Collections**: Writes a best-effort `AuditLog` entry (`event: 'import.previewed'`); no data collection reads/writes.
- **Errors/caveats**: Throws on invalid/unknown `table`, invalid `conflictMode`, missing/invalid row source, or `rows.length > MAX_ROWS`. CSV/JSON parsing throws on empty data. Audit write is swallowed on failure.

### executeImport

- **Signature**: `executeImport(params = {})` where `params = { table, rows?, fileContent?, fileType?, conflictMode, columnMapping, previewToken }`
- **Purpose**: Validates every row, then inserts/upserts/skips into the target collection (the POST `action='execute'` equivalent).
- **Input**:
  - `table` (required), `conflictMode` (required, `'skip'`|`'fail'`|`'upsert'`), row source (required, `rows` OR `fileContent`+`fileType`).
  - `columnMapping` (required object) — `{ [fileCol]: dbCol|'__skip__' }`.
  - `previewToken` (required) — must equal the recomputed token for the same table/conflictMode/rows.
- **Returns** (success): `{ success: true, totalRows, inserted, updated, skipped, validationErrors: string[] }` (`skipped` includes validation-rejected rows; `validationErrors` merges validation + per-row insert errors). On validation failure under `conflictMode='fail'`: `{ success: false, error: 'Validation failed', validationErrors, inserted: 0, updated: 0, skipped: 0, errors: number }`. On insert failure: `{ success: false, error: 'Insert failed: ...', inserted: 0, updated: 0, skipped: 0, errors: 1 }`.
- **Permission**: `import.manage`.
- **Collections**: Reads FK reference collections for existence checks (`Initiatives`, `Categories`, `Fields`, `Submissions`, `Forms`, `UserProfiles`); reads the target collection to preload unique keys (upsert/skip); inserts/updates the target collection; writes a best-effort `AuditLog` entry (`event: 'import.executed'`).
- **Errors/caveats**: Throws on invalid `table`, invalid `conflictMode`, missing `columnMapping`, missing row source, or `rows.length > MAX_ROWS`. Throws an error with `code: 'PREVIEW_TOKEN_MISMATCH'` if `previewToken` does not match. FK existence is enforced only for ref collections that preload successfully. `legacyId` is auto-assigned per collection via max+1; upsert never overwrites an existing `legacyId`. Under `conflictMode='fail'`, an insert error rethrows; otherwise errors are collected and the row is counted as skipped.

### DEFAULT_IMPORT_ORDER

- **Signature**: `DEFAULT_IMPORT_ORDER` (exported `const` array, not a function)
- **Purpose**: The dependency-safe default ordering of table keys for batch import.
- **Input**: n/a.
- **Returns**: `['initiative', 'category', 'field', 'field_options', 'submission', 'submission_value']`.
- **Permission**: none / read-only.
- **Collections**: none.
- **Errors/caveats**: Constant value; used as the default `importOrder` for `executeBatchImport`.

### getImportFileType

- **Signature**: `getImportFileType(fileName)`
- **Purpose**: Derives the import file type from a filename extension.
- **Input**: `fileName` (required) — string; non-string returns `null`.
- **Returns**: `'csv'` for `.csv`, `'json'` for `.json`, else `null` (async, so a resolved Promise of that value).
- **Permission**: none / read-only.
- **Collections**: none.
- **Errors/caveats**: Pure function, never throws; case-insensitive on the extension.

### inferImportTable

- **Signature**: `inferImportTable(fileName, allowedTables = [])`
- **Purpose**: Infers a logical table key by matching the filename's base name (extension stripped) against the allowed tables.
- **Input**: `fileName` (required string), `allowedTables` (optional string array of candidate table keys).
- **Returns**: the matching table key string, or `null` if the type is unknown or no case-insensitive base-name match exists.
- **Permission**: none / read-only.
- **Collections**: none.
- **Errors/caveats**: Pure function; relies on `getImportFileType`. Match is exact (case-insensitive) on the base name, not fuzzy.

### summarizeBatchResults

- **Signature**: `summarizeBatchResults(results = [])`
- **Purpose**: Aggregates an array of per-file import results into batch totals.
- **Input**: `results` (optional) — array of result objects each with `success` plus optional `totalRows`/`inserted`/`updated`/`skipped`.
- **Returns**: `{ totalFiles, successfulFiles, failedFiles, totalRows, inserted, updated, skipped }`.
- **Permission**: none / read-only.
- **Collections**: none.
- **Errors/caveats**: Pure reducer; missing numeric fields default to 0; never throws.

### executeBatchImport

- **Signature**: `executeBatchImport(files = [], importOrder = DEFAULT_IMPORT_ORDER)`
- **Purpose**: Resolves the table for each file (explicit or inferred from name), sorts by dependency order, runs `executeImport` per file, and returns combined results + summary.
- **Input**:
  - `files` (required array) — each `{ fileName, table?, rows?|fileContent?, fileType?, conflictMode, columnMapping, previewToken }`. `table` is used if present, otherwise inferred from `fileName`.
  - `importOrder` (optional) — array of table keys controlling sort order; defaults to `DEFAULT_IMPORT_ORDER`. Unknown tables sort last, original order as tiebreak.
- **Returns**: `{ success: boolean (all files succeeded), results: [...executeImport result merged with { fileName, table }], summary: {...summarizeBatchResults output} }`. Files with no resolvable table yield `{ success: false, fileName, error: 'Could not infer table' }`; thrown errors per file yield `{ success: false, fileName, table, error }`.
- **Permission**: `import.manage`.
- **Collections**: Same as `executeImport` (transitively, per file): FK ref collections, target collections, and `AuditLog`.
- **Errors/caveats**: Throws `Forbidden: import.manage` up front if unauthorized. Per-file failures are caught and reported in `results` rather than aborting the batch; each file still must carry its own valid `previewToken`/`columnMapping` for `executeImport` to succeed.

---

## qr.jsw

QR codes, scan analytics, and notification feed. Ported from the TM17 Next.js routes `/api/qr-codes`, `/api/qr-codes/scan|generate|download`, and `/api/notifications`. All Wix Data calls run with `{ suppressAuth: true }`; permissions are enforced explicitly via `getCurrentAccess()` from `backend/asrs.jsw`. QR images are produced via the external service `api.qrserver.com` (the Node `qrcode` lib is unavailable in Velo).

### listQrCodes

- **Signature**: `listQrCodes(scope = 'all')`
- **Purpose**: Lists QR codes (optionally filtered by scope) each with aggregated scan stats, newest first.
- **Input**: `scope` (optional string, default `'all'`) — `'survey'` filters to `qrType` in `['survey','survey_template']`; `'report'` filters to `qrType === 'report'`; any other value returns all.
- **Returns**: `{ qrCodes: [{ qrCodeId, qrCodeKey, qrType, targetId, targetUrl, description, createdAt, expiresAt, isActive, isExpired, templateTitle, stats: { totalScans, uniqueIPs, conversions, conversionRate, lastScannedAt } }] }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads `QrCodes`, `Forms` (template titles by `legacyId`), and `QrScans` (per code).
- **Errors/caveats**: throws `Forbidden: surveys.distribute`. N+1 query pattern (one `QrScans` query per code); all queries capped at `limit(1000)`. `templateTitle` only populated for `survey_template` codes with a matching form.

### generateQrCode

- **Signature**: `generateQrCode({ qrType, targetId, description, expiresAt, baseUrl })`
- **Purpose**: Creates a new QR code row with a random key, computed target URL, and a hosted image URL.
- **Input**: `qrType` (required, one of `'survey' | 'report' | 'survey_template'`); `targetId` (optional, embedded as `template` for `survey_template` else `id`); `description` (optional); `expiresAt` (optional ISO string); `baseUrl` (optional, defaults to `'https://example.com'`).
- **Returns**: `{ success: true, qrCode: { qrCodeId, qrCodeKey, targetUrl, qrType, targetId, dataUrl, description, expiresAt, createdAt } }` where `dataUrl` is the hosted PNG image URL (400px).
- **Permission**: `surveys.distribute`.
- **Collections**: writes `QrCodes` (also reads it to compute the next `legacyId`).
- **Errors/caveats**: throws `Forbidden: surveys.distribute`, `Missing required field: qrType`, or `Invalid qrType: ...`. `legacyId` is derived from a max-query (race-prone under concurrency). `createdByUserLegacyId` set from access or null.

### recordQrScan

- **Signature**: `recordQrScan({ qrCodeKey, convertedToSubmission, ipAddress, userAgent, referrer })`
- **Purpose**: Records a scan event for a QR code and returns the code's resolved metadata.
- **Input**: `qrCodeKey` (required string); `convertedToSubmission` (optional, truthy-strict — only `=== true` counts); `ipAddress`, `userAgent` (optional, default `'unknown'`); `referrer` (optional, default `null`).
- **Returns**: on success `{ success: true, scan: { scanId, qrCodeId, scannedAt }, qrCode: { qrCodeKey, targetUrl, qrType, targetId, isActive, isExpired } }`; if key unknown `{ success: false, error: 'QR code not found', details }`.
- **Permission**: `surveys.take`.
- **Collections**: reads `QrCodes` (by key), writes `QrScans`.
- **Errors/caveats**: throws `Forbidden: surveys.take` or `Missing required field: qrCodeKey`. Records the scan even when the QR code is inactive or expired (matches original behavior); the unknown-key case returns a `success: false` object rather than throwing.

### getQrScanStats

- **Signature**: `getQrScanStats(qrCodeKey)`
- **Purpose**: Returns aggregated scan statistics for a single QR code, including a last-30-days daily breakdown.
- **Input**: `qrCodeKey` (required string).
- **Returns**: on success `{ success: true, qrCode: { qrCodeId, qrCodeKey, qrType, targetId, targetUrl, description, createdAt, isActive, expiresAt }, stats: { totalScans, uniqueIPs, conversions, conversionRate, lastScannedAt, scansByDate: [{ date, count }] } }`; if key unknown `{ success: false, error: 'QR code not found' }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads `QrCodes` and `QrScans`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute` or `Missing required parameter: qrCodeKey`. `scansByDate` includes only scans within the last 30 days, sorted newest date first. Scans query capped at `limit(1000)`.

### getQrDownload

- **Signature**: `getQrDownload({ qrCodeKey, format = 'png', size = 400 })`
- **Purpose**: Returns a hosted image URL plus a suggested filename and content type for client-side download (Velo can't stream binary).
- **Input**: `qrCodeKey` (required string); `format` (optional, `'png'` or `'svg'`, default `'png'`); `size` (optional, parsed as int, must be 100–2000, default 400).
- **Returns**: on success `{ success: true, filename, contentType, imageUrl }`; if key unknown `{ success: false, error: 'QR code not found', details }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads `QrCodes` (by key).
- **Errors/caveats**: throws `Forbidden: surveys.distribute`, `Missing required parameter: qrCodeKey`, `Invalid format parameter: ...`, or `Invalid size parameter: ...`. Returns a URL, not actual binary file data.

### updateQrCode

- **Signature**: `updateQrCode(legacyId, patch = {})`
- **Purpose**: Patches a whitelisted set of fields on an existing QR code (activate/deactivate, edit description/expiry, etc.).
- **Input**: `legacyId` (required, coerced via `Number()`); `patch` (object; only keys `isActive`, `description`, `expiresAt`, `targetUrl`, `qrType`, `targetId` are applied, all others ignored).
- **Returns**: on success `{ success: true, qrCode: <updated row> }`; if not found `{ success: false, error: 'QR code not found' }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads and writes `QrCodes`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute`. Does not recompute `targetUrl` when `qrType`/`targetId` change (caller must pass it explicitly). Returns the merged row including Wix system fields.

### deleteQrCode

- **Signature**: `deleteQrCode(legacyId)`
- **Purpose**: Deletes a QR code and all of its associated scan rows.
- **Input**: `legacyId` (required, coerced via `Number()`).
- **Returns**: on success `{ success: true }`; if not found `{ success: false, error: 'QR code not found' }`.
- **Permission**: `surveys.distribute`.
- **Collections**: reads/removes from `QrScans` (all matching scans, one `remove` per row) and removes from `QrCodes`.
- **Errors/caveats**: throws `Forbidden: surveys.distribute`. Cascade delete is sequential and not transactional; scans capped at `limit(1000)` so codes with more scans leave a remainder.

### buildNotificationsFeed

- **Signature**: `buildNotificationsFeed({ userType, surveySubmissions = [], reports = [], initiatives = [], activeSurveys = [] })`
- **Purpose**: Pure function that assembles and sorts a notification list from pre-fetched data, branching on user type.
- **Input**: `userType` (string; `'public'` selects the public branch, anything else the staff branch); `surveySubmissions`, `reports`, `initiatives`, `activeSurveys` (optional arrays, default `[]`) — shapes match the maps in `getNotifications`.
- **Returns**: array of `{ id, type, title, description, timestamp }`, sorted newest-first by `timestamp` (null timestamps sink to the end). Public branch yields `survey` (from `activeSurveys`) and `report` (published only) items; staff branch yields `survey` (submissions), `report` (all), and `initiative` items.
- **Permission**: none / read-only (synchronous, no `getCurrentAccess` call).
- **Collections**: none (operates on passed-in data).
- **Errors/caveats**: does not throw; the only export that is a synchronous, non-gated pure helper. Initiative notifications always carry `timestamp: null`.

### getNotifications

- **Signature**: `getNotifications()`
- **Purpose**: Assembles the notification feed for the current member by fetching recent records and delegating to `buildNotificationsFeed`.
- **Input**: none (derives `userType` from `getCurrentAccess()`: `access.userType`, else `'staff'` if `userLegacyId` present, else `'public'`).
- **Returns**: `{ notifications: [...] }` — the sorted feed truncated to the first 50 items.
- **Permission**: none / read-only — calls `getCurrentAccess()` to determine `userType` but does not enforce any permission key.
- **Collections**: reads `LegacySurveys` (newest 20), `Reports` (newest 20), `Initiatives` (newest 20 plus a full up-to-1000 map for name resolution), `SurveyDistributions` (newest 20), and `Forms` (up to 1000) to resolve initiative names.
- **Errors/caveats**: does not throw on missing data (empty collections just yield an empty feed). Active surveys are filtered to non-`closed` status with today between `startDate` and `endDate` (compared as `YYYY-MM-DD` strings using local date). Initiative name resolution chains `SurveyDistributions.surveyTemplateId → Forms.legacyId → Forms.initiativeLegacyId → Initiatives.initiativeName`.
