# Wix Single-Page Dashboard Design

## Goal

Add a members-only `/dashboard` page to the existing ASRS Wix site that
reproduces the original TM17 Next.js operations console while using the
stabilized Wix Velo backend.

The public Wix website and Visual Data page remain separate. The dashboard is
an additional application page for signed-in members.

## Reference UI

The original Next.js application is the visual and workflow reference:

- fixed 260px desktop sidebar;
- 64px top bar with page title, search, notifications, and account menu;
- `#F9FAFB` workspace background;
- white cards with `#E5E7EB` borders and 12px corner radius;
- Arial/Helvetica typography with `#111827` primary text;
- `#E67E22` primary actions and active-navigation state;
- compact statistic cards, tab bars, status pills, forms, and data tables;
- mobile sidebar drawer, wrapped action buttons, stacked metrics, and
  horizontally scrollable dense tables.

The Wix dashboard should be recognizably the same application without copying
Next.js-specific routing, session, or server infrastructure.

## Page Architecture

Create one Wix Editor page named **ASRS Dashboard** with URL `/dashboard`.
Configure it as members-only.

The page contains:

- one Wix HTML Component with ID `#dashboardApp`;
- no duplicated Wix-native controls for individual dashboard fields;
- optional hidden loading/fallback text outside the component;
- a link or button to return to the public ASRS website.

The HTML component is a single-page application. Sidebar navigation changes
the active module without navigating to another Wix page.

This approach is required because reproducing the console with separately
positioned Wix Editor elements would create hundreds of fragile elements,
duplicate layout logic, and make responsive behavior impractical.

## Repository Components

### Dashboard HTML Application

Create `src/public/dashboard-app.html`.

Responsibilities:

- render the complete dashboard shell;
- maintain client-side view and form state;
- render loading, empty, success, and error states;
- send allowlisted action messages to Wix page code;
- receive normalized data and errors;
- implement responsive navigation and dialogs;
- contain no Wix secrets or authorization decisions.

### Wix Page Bridge

The Wix Editor creates the dashboard page code file. After synchronization,
that generated file imports a bridge module from `public/dashboard-bridge`.

Responsibilities:

- listen for `#dashboardApp.onMessage`;
- validate message shape, action name, and payload;
- call only registered backend `.jsw` functions;
- return a response carrying the original request ID;
- reject unknown actions;
- send the current access model during initialization;
- never trust role or permission values sent by the HTML component.

### Shared Dashboard Protocol

Create `src/public/dashboard-protocol.js`.

Request:

```js
{
  channel: 'asrs-dashboard',
  version: 1,
  requestId: 'unique-string',
  action: 'initiatives.list',
  payload: {}
}
```

Success response:

```js
{
  channel: 'asrs-dashboard',
  version: 1,
  requestId: 'unique-string',
  ok: true,
  data: {}
}
```

Failure response:

```js
{
  channel: 'asrs-dashboard',
  version: 1,
  requestId: 'unique-string',
  ok: false,
  error: {
    code: 'FORBIDDEN',
    message: 'You do not have permission to perform this action.'
  }
}
```

Payloads must be plain JSON-compatible values. Page code applies input size
limits before forwarding import files, report snapshots, or images.

## Navigation And Permissions

The dashboard navigation matches the original application.

| Group | Module | Permission |
| --- | --- | --- |
| Main | Dashboard | signed-in member |
| Main | Initiatives | `initiatives.manage` |
| Main | Reports | `reporting.view` |
| Main | Surveys | `surveys.distribute` |
| Analytics | Goals & Scoring | `goals.manage` |
| Analytics | Progress | `performance.view` |
| Analytics | Categories | `initiatives.manage` |
| Admin | User Management | `users.manage` |
| Admin | Audit Logs | `audit.view` |
| Admin | Budgets | `budgets.manage` |
| Admin | Conflicts | `conflicts.manage` |
| Admin | Import | `import.manage` |

The HTML component hides unavailable modules using access data. Every backend
function continues enforcing permissions independently. UI visibility is
never treated as authorization.

## Functional Modules

### Dashboard

- greeting and current date;
- quick actions permitted for the current member;
- active initiative, survey, published report, and total initiative counts;
- recent initiatives table;
- notifications indicator and feed.

### Initiatives

- summary counts;
- list, create, update, and delete;
- status, attributes, questions, category, and visibility settings;
- member and participant management;
- submission detail;
- audit-reason dialog for mutations that require one.

### Reports

- published and management tabs;
- initiative, date, text, and status filtering;
- report creation wizard;
- filters, expressions, sorting, trends, and optional AI analysis;
- preview, publish/status update, reorder, compare, delete, and AI insights;
- charts, table data, metrics, explainability, and trend display.

### Surveys

- template list and response analytics;
- template form builder and preview;
- submission list and detail;
- active distributions;
- distribution creation;
- QR generation, download link, status, deletion, and scan statistics;
- public survey completion remains outside the members-only dashboard.

### Goals And Progress

- initiative selector;
- goal CRUD and weighted scoring;
- score and progress summaries;
- progress-history display;
- optimistic conflict creation and conflict resolution workflow.

### Categories

- category CRUD;
- initiative-category relationships;
- category reassignment before deletion where required.

### Budgets

- budget performance summary and drilldown;
- allocation CRUD;
- allocation history;
- fiscal year and initiative filtering.

### Users And Roles

- user search and role filtering;
- user creation, role update, and deletion;
- role creation, rename, permission replacement, and deletion;
- protections for self-deletion, the last admin, and system roles.

Wix Members remains the credential authority. Dashboard user administration
manages `UserProfiles` and application roles; it does not expose passwords.

### Audit, Conflicts, And Import

- audit search and filtering;
- conflict list, detail, resolve, edit, and delete;
- import schema selection, file parsing, preview, conflict mode, apply, and
  batch results;
- client file reads are passed as text to the existing import backend, subject
  to payload-size limits.

### Profile And Account

- display and edit application profile data;
- launch Wix-native account/password management for credential changes;
- logout through Wix Members;
- account deletion must respect the existing last-admin protection.

## UI Component System

The HTML application defines reusable rendering primitives:

- `AppShell`;
- `Sidebar`;
- `Topbar`;
- `PageHeader`;
- `StatCard`;
- `Card`;
- `DataTable`;
- `Tabs`;
- `StatusPill`;
- `FilterBar`;
- `FormField`;
- `Modal`;
- `ConfirmReasonDialog`;
- `Stepper`;
- `EmptyState`;
- `Toast`;
- `LoadingState`;
- `ErrorState`.

Modules use these primitives rather than defining independent visual systems.
All user-supplied text is inserted with text-safe DOM APIs, not raw HTML.

## Data Loading

Initialization:

1. Page code calls `getCurrentAccess()`.
2. Page code verifies that a Wix member is signed in.
3. Page code sends access, profile, and protocol readiness to the component.
4. The component builds permission-aware navigation.
5. The dashboard module loads its summary and notifications.

Other modules load on first activation and may cache their latest successful
read. Successful mutations invalidate and reload affected module data.

Large collections use server-side filtering where the backend supports it.
Where current `.jsw` methods return bounded arrays, the component performs
client pagination without silently dropping rows.

## Error Handling

- Unknown bridge action: `UNKNOWN_ACTION`.
- Invalid message or payload: `INVALID_REQUEST`.
- Signed-out member: `UNAUTHENTICATED`.
- Backend permission rejection: `FORBIDDEN`.
- Missing record: `NOT_FOUND`.
- Validation failure: `VALIDATION_ERROR`.
- Unexpected failure: `INTERNAL_ERROR` with a user-safe message.

The component shows inline field errors for validation failures, a toast for
successful mutations, and a retryable error state for failed reads. It never
displays stack traces, secret names, raw Wix errors, or collection contents
that the active permission does not authorize.

## Security

- `/dashboard` is members-only in Wix Editor.
- The page bridge uses a fixed action registry, not dynamic module/function
  names from browser messages.
- Backend `.jsw` permission checks remain authoritative.
- `permissions.json` remains restrictive for anonymous callers.
- Destructive actions require confirmation.
- Sensitive user, audit, distribution recipient, budget, and import data are
  never preloaded for callers without the corresponding permission.
- OpenAI credentials remain in Wix Secrets Manager and never enter the HTML
  component.

## Responsive Behavior

Desktop:

- fixed left sidebar;
- sticky top bar;
- content width fills the remaining viewport;
- multi-column metrics and form layouts.

Tablet:

- sidebar becomes an overlay drawer;
- top search reduces in width;
- grids use two columns where space permits.

Mobile:

- hamburger navigation;
- one-column content and statistic cards;
- actions wrap;
- forms stack;
- tables use horizontal scrolling or responsive row cards depending on the
  operation;
- dialogs fill most of the viewport.

## Testing

Automated tests cover:

- protocol request and response validation;
- bridge allowlist behavior;
- permission-to-navigation mapping;
- access initialization;
- dashboard summary shaping;
- representative list/create/update/delete workflows;
- destructive confirmation;
- error normalization;
- stale response handling by request ID;
- HTML escaping and safe text rendering;
- mobile menu and responsive state logic.

Browser verification covers:

- anonymous redirect/member gate;
- public, staff, and admin navigation;
- every module's primary read and mutation path;
- desktop and mobile layouts;
- no browser page exceptions;
- no unauthorized data appearing in component messages.

## Wix Editor Setup

Manual Editor work:

1. Create **ASRS Dashboard** at `/dashboard`.
2. Set page access to members-only.
3. Add one HTML Component and set its ID to `#dashboardApp`.
4. Stretch it to the page width and give it sufficient viewport height.
5. Add the public-site return link if it is not rendered inside the component.
6. Synchronize the site so the generated dashboard page code file appears in
   the repository.
7. Connect the generated page code to the dashboard bridge.

Publishing is a separate approval gate after preview, role-based smoke tests,
and CMS collection setup are complete.

## Delivery Sequence

1. Dashboard shell, protocol, bridge, access, and responsive navigation.
2. Dashboard, initiatives, reports, and surveys.
3. Goals, progress, categories, and budgets.
4. Users, roles, audit, conflicts, imports, and profile.
5. Full role matrix, responsive browser tests, Wix preview, and release
   checklist.

Each phase leaves the dashboard usable and testable. No phase weakens backend
authorization to simplify the UI.
