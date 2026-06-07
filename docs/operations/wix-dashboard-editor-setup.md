# Wix Dashboard Editor Setup

This page connects the generated ASRS dashboard embed to the Wix/Velo backend.
Do not create the page code file manually. Wix generates the `src/pages/*` file
after the page is created in the Editor and synced to the repository.

## Editor Page

1. Open Wix Editor for site `cca91433-95f1-4f32-a60f-b5f6857edcf6`.
2. Add a page named `ASRS Dashboard` with URL `/dashboard`.
3. Set page permissions to Members Only.
4. Hide the public site header and footer on this page if the Editor supports it.
5. Add `Embed Code` -> `Embed HTML`.
6. Set the HTML component element ID to `dashboardApp`.
7. Stretch the component to full viewport width and set the height to at least `900px`.
8. Paste the complete contents of `src/public/dashboard-embed.html` into the HTML component.
9. Save, then synchronize Editor changes to the repository.

## Find Generated Page Code

After the Editor sync completes locally, run:

```bash
rg -l "dashboardApp" src/pages
```

Expected result: exactly one dashboard page code file.

If no file is returned, the page or HTML component has not been synced from the
Editor yet. If more than one file is returned, remove duplicate dashboard HTML
components in the Editor and sync again.

## Page Code

Add this code to the generated dashboard page file:

```js
import wixLocationFrontend from 'wix-location-frontend';
import { authentication } from 'wix-members-frontend';
import {
  createDashboardActions,
  installDashboardBridge,
} from 'public/dashboard-bridge';

$w.onReady(function () {
  const component = $w('#dashboardApp');
  installDashboardBridge(component, createDashboardActions({
    openAccount: async () => authentication.promptLogin(),
    logout: async () => {
      await authentication.logout();
      wixLocationFrontend.to('/');
    },
    goHome: () => wixLocationFrontend.to('/'),
  }));
});
```

If `wix sync-types` exposes a different Wix Members account-dialog method, use
the generated typed frontend API for the account action. Keep the bridge actions
named `openAccount`, `logout`, and `goHome`.

## Verification

Run these checks after adding the generated page code:

```bash
npm run lint
npm run build:dashboard
npx wix preview --source local
```

In Wix preview:

- signed-out visitors should see the Wix member gate for `/dashboard`;
- public members should see Dashboard and My Profile only;
- staff members should see only their permitted operations modules;
- admin members should see every dashboard module.
