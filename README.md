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

- SQLite store: `data/rfq.db` (some small collections still use JSON files in `data/`)
- Server entry: `server/index.mjs` (`server/bom-api-server.mjs` is the legacy single-file server and is no longer used)

cd C:\apps\RFQ-BOM-Control          # your clone
git pull

# First deploy (copies the repo's current data\ into the publish folder, opens the firewall port)
powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM -SeedData -OpenFirewall

# Every update after that
powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM



What to do now:
1. Press Ctrl+C, then force-stop the service:
sc.exe queryex RFQ-BOM          # note the PID
taskkill /PID <PID> /T /F
2. Look at why the app crashes:
Get-Content D:\wwwroot\RFQ\logs\rfq.log -Tail 40
3. Paste the log output here. Re-running the script with the fix won't hang anymore, but the app will crash the same way until we fix the cause the log shows.

PS D:\src\RFQ-BOM-Control> sc.exe queryex RFQ-BOM

SERVICE_NAME: RFQ-BOM
        TYPE               : 10  WIN32_OWN_PROCESS
        STATE              : 3  STOP_PENDING
                                (NOT_STOPPABLE, NOT_PAUSABLE, IGNORES_SHUTDOWN)
        WIN32_EXIT_CODE    : 0  (0x0)
        SERVICE_EXIT_CODE  : 0  (0x0)
        CHECKPOINT         : 0x2
        WAIT_HINT          : 0xdac
        PID                : 2536
        FLAGS              :
PS D:\src\RFQ-BOM-Control> taskkill /PID 2536 /T /F
成功: PID 2536 のプロセス (PID 920 の子プロセス) を終了しました。
PS D:\src\RFQ-BOM-Control> Get-Content D:\wwwroot\RFQ\logs\rfq.log -Tail 40
[rfq-api] serving frontend from D:\wwwroot\RFQ\app\web
[rfq-api] http://0.0.0.0:3001
[backup] startup snapshot: D:\wwwroot\RFQ\data\backups\2026-12-03-startup
PS D:\src\RFQ-BOM-Control>
