# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Operations

- Admin database control page: `#/db-control`
- Backup snapshot should be created before high-risk releases
- BOM import now supports dry-run validation with row-level error reporting

## BOM Data Source Switching

`BOMService` now supports three modes:

- `VITE_BOM_SOURCE=supabase`
  - Use the current Supabase-backed BOM source only.
- `VITE_BOM_SOURCE=api`
  - Use an internal BOM API only.
- `VITE_BOM_SOURCE=auto`
  - Try internal API first, then fall back to Supabase if the API is unavailable.

Optional setting:

- `VITE_BOM_API_BASE_URL=http://your-internal-host:3000`

Local internal-test commands:

- `npm run dev:api`
  - Start the BOM API only
- `npm run dev:internal`
  - Start the local BOM API and Vite together with `VITE_BOM_SOURCE=api`

Expected internal API endpoints:

- `GET /boms`
- `GET /boms/count`
- `GET /boms/:id`
- `POST /boms`
- `DELETE /boms/:id`
- `POST /boms/batch-delete`

Current internal-test implementation:

- File-backed local store: `data/boms.json`
- Server entry: `server/bom-api-server.mjs`

cd C:\apps\RFQ-BOM-Control          # your clone
git pull

# First deploy (copies the repo's current data\ into the publish folder, opens the firewall port)
powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM -SeedData -OpenFirewall

# Every update after that
powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM

PS D:\src\RFQ-BOM-Control> powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\wwwroot\RFQ
Source : D:\src\RFQ-BOM-Control (commit 77e28a9)
Publish: D:\wwwroot\RFQ
Node   : C:\Program Files\nodejs\node.exe (v26.13.0)

==> Installing build dependencies (npm ci)
npm warn deprecated inflight@1.0.6: This module is not supported, and leaks memory. Do not use it. Check out lru-cache if you want a good and tested way to coalesce async requests by a key value, which is much more comprehensive and powerful.
npm warn deprecated rimraf@2.6.3: Rimraf versions prior to v4 are no longer supported
npm warn deprecated glob@7.2.3: Old versions of glob are not supported, and contain widely publicized security vulnerabilities, which have been fixed in the current version. Please update. Support for old versions may be purchased (at exorbitant rates) by contacting i@izs.me
npm warn deprecated whatwg-encoding@3.1.1: Use @exodus/bytes instead for a more spec-conformant and faster implementation
npm warn deprecated prebuild-install@7.1.3: No longer maintained. Please contact the author of the relevant native addon; alternatives are available.
npm warn deprecated boolean@3.2.0: Package no longer supported. Contact Support at https://www.npmjs.com/support for more info.

added 645 packages in 16s
npm warn install-scripts 2 packages have install scripts not yet covered by allowScripts:
npm warn install-scripts   electron@40.10.0 (postinstall: node install.js)
npm warn install-scripts   electron-winstaller@5.4.0 (install: node ./script/select-7z-arch.js)
npm warn install-scripts
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.

==> Building frontend

> rfq-control-system@0.0.0 build
> vite build --outDir D:\wwwroot\RFQ\staging\app\web --emptyOutDir

vite v7.3.3 building client environment for production...
node_modules/react-router/dist/development/index.mjs (11:0): Module level directives cause errors when bundled, "use client" in "node_modules/react-router/dist/development/index.mjs" was ignored.
node_modules/react-router/dist/development/dom-export.mjs (1:0): Module level directives cause errors when bundled, "use client" in "node_modules/react-router/dist/development/dom-export.mjs" was ignored.
✓ 1804 modules transformed.
../../wwwroot/RFQ/staging/app/web/index.html                                     0.48 kB │ gzip:   0.31 kB
../../wwwroot/RFQ/staging/app/web/assets/index-CU3L-Z85.css                      5.17 kB │ gzip:   1.86 kB
../../wwwroot/RFQ/staging/app/web/assets/x-Ejc2kOjZ.js                           0.17 kB │ gzip:   0.16 kB
../../wwwroot/RFQ/staging/app/web/assets/clock-tv1dt80j.js                       0.18 kB │ gzip:   0.17 kB
../../wwwroot/RFQ/staging/app/web/assets/trending-up-D2a1Q7JA.js                 0.19 kB │ gzip:   0.18 kB
../../wwwroot/RFQ/staging/app/web/assets/user-CgqvkF2D.js                        0.20 kB │ gzip:   0.19 kB
../../wwwroot/RFQ/staging/app/web/assets/info-BAwA873Q.js                        0.21 kB │ gzip:   0.19 kB
../../wwwroot/RFQ/staging/app/web/assets/circle-plus-BZqTmowJ.js                 0.21 kB │ gzip:   0.19 kB
../../wwwroot/RFQ/staging/app/web/assets/dollar-sign-CUGXXOa4.js                 0.23 kB │ gzip:   0.20 kB
../../wwwroot/RFQ/staging/app/web/assets/panels-top-left-DACoshsx.js             0.24 kB │ gzip:   0.21 kB
../../wwwroot/RFQ/staging/app/web/assets/square-check-big-DE7dlSD8.js            0.24 kB │ gzip:   0.21 kB
../../wwwroot/RFQ/staging/app/web/assets/upload-P6xfM9aX.js                      0.24 kB │ gzip:   0.20 kB
../../wwwroot/RFQ/staging/app/web/assets/activity-CJ88QsWJ.js                    0.25 kB │ gzip:   0.21 kB
../../wwwroot/RFQ/staging/app/web/assets/database-BS3GGCb4.js                    0.26 kB │ gzip:   0.21 kB
../../wwwroot/RFQ/staging/app/web/assets/shield-CA_nvHZz.js                      0.28 kB │ gzip:   0.23 kB
../../wwwroot/RFQ/staging/app/web/assets/pen-line-D0yu4Mtt.js                    0.29 kB │ gzip:   0.24 kB
../../wwwroot/RFQ/staging/app/web/assets/users-uG0G2ftx.js                       0.32 kB │ gzip:   0.24 kB
../../wwwroot/RFQ/staging/app/web/assets/save-BjCkDk_L.js                        0.34 kB │ gzip:   0.24 kB
../../wwwroot/RFQ/staging/app/web/assets/clipboard-list-pgfwbF4l.js              0.42 kB │ gzip:   0.27 kB
../../wwwroot/RFQ/staging/app/web/assets/corner-down-right-TFDLSXS3.js           0.59 kB │ gzip:   0.37 kB
../../wwwroot/RFQ/staging/app/web/assets/trash-2-CU_wmv-h.js                     0.65 kB │ gzip:   0.36 kB
../../wwwroot/RFQ/staging/app/web/assets/layers-Bz5oH6zq.js                      0.77 kB │ gzip:   0.38 kB
../../wwwroot/RFQ/staging/app/web/assets/AuditService-Brjcn1-X.js                0.79 kB │ gzip:   0.47 kB
../../wwwroot/RFQ/staging/app/web/assets/forecastLink-CL_TdyhI.js                0.80 kB │ gzip:   0.49 kB
../../wwwroot/RFQ/staging/app/web/assets/createLucideIcon-CuBtnfRV.js            1.20 kB │ gzip:   0.69 kB
../../wwwroot/RFQ/staging/app/web/assets/CurrencyService-DI0GSN4m.js             2.33 kB │ gzip:   1.21 kB
../../wwwroot/RFQ/staging/app/web/assets/BOMService-CTFzXCqR.js                  2.34 kB │ gzip:   0.96 kB
../../wwwroot/RFQ/staging/app/web/assets/Login-D2VEbGpp.js                       3.07 kB │ gzip:   1.38 kB
../../wwwroot/RFQ/staging/app/web/assets/StorageService-CbkMLIBV.js              3.46 kB │ gzip:   1.37 kB
../../wwwroot/RFQ/staging/app/web/assets/SubfeatureCatalogService-CEQPGoT3.js    4.00 kB │ gzip:   1.59 kB
../../wwwroot/RFQ/staging/app/web/assets/RoleManagement-BXnWYCWp.js              4.46 kB │ gzip:   1.75 kB
../../wwwroot/RFQ/staging/app/web/assets/DatabaseControl-ptU9OztZ.js             6.96 kB │ gzip:   2.24 kB
../../wwwroot/RFQ/staging/app/web/assets/AuditLog-CWo4y1jW.js                    8.53 kB │ gzip:   2.37 kB
../../wwwroot/RFQ/staging/app/web/assets/UserManagement-4SB5lZKr.js             12.15 kB │ gzip:   2.99 kB
../../wwwroot/RFQ/staging/app/web/assets/Dashboard-xDa-3TtV.js                  13.45 kB │ gzip:   4.21 kB
../../wwwroot/RFQ/staging/app/web/assets/ColumnMappingPreview-B05FHAmt.js       14.73 kB │ gzip:   4.61 kB
../../wwwroot/RFQ/staging/app/web/assets/Materials-DAfJIPu4.js                  49.35 kB │ gzip:  12.08 kB
../../wwwroot/RFQ/staging/app/web/assets/OverviewDashboard-CZFmUaLd.js          49.74 kB │ gzip:  13.21 kB
../../wwwroot/RFQ/staging/app/web/assets/BOMManagement-CE5GWsWi.js              73.11 kB │ gzip:  17.86 kB
../../wwwroot/RFQ/staging/app/web/assets/QuotationManagement-C4T5RFx2.js        84.44 kB │ gzip:  22.31 kB
../../wwwroot/RFQ/staging/app/web/assets/index-BDNpZp52.js                     323.46 kB │ gzip: 104.92 kB
../../wwwroot/RFQ/staging/app/web/assets/xlsx--alyKuZr.js                      424.72 kB │ gzip: 141.81 kB
✓ built in 3.59s

==> Staging backend

==> Installing production dependencies
npm warn deprecated prebuild-install@7.1.3: No longer maintained. Please contact the author of the relevant native addon; alternatives are available.

added 135 packages in 12s
Stopping service RFQ-BOM ...


