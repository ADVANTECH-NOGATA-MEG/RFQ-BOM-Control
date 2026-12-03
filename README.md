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

==> Configuring service RFQ-BOM
Service "RFQ-BOM" installed successfully!
Firewall rule 'RFQ-BOM (TCP 3001)' created.

==> Starting service
RFQ-BOM: Unexpected status SERVICE_START_PENDING in response to START control.
'C:\ai_tools\fd\nssm.exe start RFQ-BOM' failed with exit code 1
発生場所 D:\src\RFQ-BOM-Control\scripts\deploy-windows.ps1:69 文字:32
+ ... DE -ne 0) { throw "'$Exe $($Arguments -join ' ')' failed with exit co ...
+                 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : OperationStopped: ('C:\ai_tools\fd...ith exit code 1:String) [], RuntimeException
    + FullyQualifiedErrorId : 'C:\ai_tools\fd\nssm.exe start RFQ-BOM' failed with exit code 1
