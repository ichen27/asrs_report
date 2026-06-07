# Wix Release Checklist

This runbook covers the TM17 Next.js-to-Wix Velo migration. Publishing and live
CMS mutation remain manual approval gates.

## Required Wix Setup

Create these backend-only CMS collections before exercising any create flow:

- `LegacyIdCounters`: `_id` text, `collection` text, `nextValue` number,
  `updatedAt` datetime.
- `LegacyIdLocks`: `_id` text, `collection` text, `owner` text,
  `expiresAt` datetime.

Set collection permissions so only backend code can read or write them. Store
the OpenAI credential in Wix Secrets Manager as `OPENAI_API_KEY`; do not add an
API key field to `AppSettings`.

## Data Export Audit

Export every ASRS CMS collection as `<Collection>.json` into one directory.
Each file may be a JSON array or a Wix export object with an `items` array.

```bash
WIX_DATA_SANDBOX_DIR=/absolute/path/to/export npm run audit:wix-data -- \
  --dataset sandbox \
  --output /tmp/asrs-sandbox-audit.json \
  --fail-on-issues
```

The audit is read-only. It checks duplicate legacy IDs, required form,
distribution and generation-log fields, domain orphans, plaintext secrets, and
unknown role permissions.

## Repair Export

Repairs operate on JSON exports, not directly against Wix CMS. Dry-run is the
default:

```bash
npm run repair:wix-data -- --dataset sandbox --input /path/to/export \
  --repair-orphans --seed-counters --remove-plaintext-secrets
```

Apply only after reviewing the listed changes:

```bash
npm run repair:wix-data -- --dataset sandbox --input /path/to/export \
  --apply --repair-orphans --seed-counters --remove-plaintext-secrets
```

Before writing, the tool copies the full export to
`backups/wix/<timestamp>/`. Import the repaired files through Wix CMS only
after a second audit reports no critical findings.

Live export writes additionally require:

```bash
--dataset live --apply --confirm-live cca91433-95f1-4f32-a60f-b5f6857edcf6
```

This confirms the repository site ID; it does not publish or connect to Wix.

## Local Verification

```bash
npm test
npm run lint
npm audit --omit=dev
npx wix preview --source local
```

In preview, verify:

- Visual Data loads initiative options and only enabled public trends.
- Anonymous users cannot access draft reports or staff operations.
- Staff navigation is hidden for anonymous/public members.
- Initiative/report/survey updates preserve fields omitted by the caller.
- Create operations allocate unique legacy IDs.
- Initiative and template deletion remove dependent normalized records.

## Wix Editor Elements

The Visual Data page needs:

`#initiativeDropdown`, `#initiativeTitle`, `#initiativeDescription`,
`#summaryText`, `#chartRepeater`, `#trendRepeater`, `#emptyState`,
`#errorState`, and `#loadingState`.

Chart repeater items need `#chartLabel` and `#chartValue`. Trend repeater items
need `#trendTitle`, `#trendDescription`, and `#trendValue`.

The master page needs `#staffMenuButton` and `#memberLoginButton`.
Page code tolerates absent elements during staged Editor setup, but the page
will remain incomplete until these elements are added and connected.

## Dashboard Editor Elements

Create a members-only page named `ASRS Dashboard` at `/dashboard`, then add one
HTML component with element ID `#dashboardApp`. Paste the complete generated
`src/public/dashboard-embed.html` contents into that component and sync the
Editor changes back to the repository.

After sync, add the bridge code from
`docs/operations/wix-dashboard-editor-setup.md` to the generated dashboard page
code file. Do not create the `src/pages/*` file manually; Wix associates page
code by generated filename.

## Dashboard Smoke

Run the local iframe smoke harness before Wix preview:

```bash
npm run build:dashboard
npm run smoke:dashboard
```

Open the printed local URL and verify the desktop and mobile layouts. The smoke
harness uses deterministic local fixtures and must not contain live Wix data or
credentials.

2026-06-06 local dashboard smoke result:

- Desktop screenshot captured at `/tmp/asrs-dashboard-desktop.png`.
- Mobile screenshot captured at `/tmp/asrs-dashboard-mobile.png`.
- Admin fixture rendered all dashboard navigation modules.
- Browser click-through covered Dashboard, Initiatives, Reports, Surveys,
  Goals & Scoring, Progress, Categories, User Management, Audit Logs, Budgets,
  Conflicts, Import, and My Profile with no reported page errors.

## Promotion

1. Record the candidate commit SHA.
2. Export and audit sandbox data.
3. Run local tests, lint, production dependency audit, and Wix preview.
4. Export live data and run a read-only audit.
5. Review any live repair separately; never combine repair approval with
   publish approval.
6. Confirm Wix Git synchronization to the candidate SHA.
7. Publish only after explicit approval.
8. Smoke-test anonymous, public-member, staff, and admin paths.
9. Record the published SHA and backup directory as the rollback point.

## Release Record

- Candidate SHA:
- Sandbox audit:
- Live audit:
- Backup directory:
- Preview result: 2026-06-05 local preview compiled and loaded the homepage and
  `/visualdata` branch revision without page exceptions. Existing Editor page
  does not yet contain the required Visual Data or master-page element IDs.
- Dashboard preview result: 2026-06-06 `npx wix preview --source local`
  created preview deployment `https://wix.to/unIgxqg` after local code
  validation passed. The Editor-created `/dashboard` page is still not synced
  into `src/pages`; `rg -l "dashboardApp" src/pages` returns no generated page
  file, so the members-only dashboard route and role matrix remain manual
  gates until the Wix Editor setup in
  `docs/operations/wix-dashboard-editor-setup.md` is completed.
- Dashboard manual gates: confirm `LegacyIdCounters` and `LegacyIdLocks` exist
  with backend-only permissions; confirm `OPENAI_API_KEY` exists in Wix Secrets
  Manager if AI report insights are enabled; paste the current generated
  `src/public/dashboard-embed.html` into the `#dashboardApp` HTML component;
  confirm `/dashboard` is members-only; do not run live repairs, mutate live
  CMS data, or publish without explicit approval.
- Approved by:
- Published SHA:
- Production smoke result:
