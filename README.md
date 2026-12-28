# OpsDesk

Incident management for engineering and IT teams. Register, create a workspace and add teammates by registered email. Members can triage incidents, assign owners, comment and follow the audit history. Admins can rename the workspace, change roles and remove members. Reassign incidents before removing an owner. The last admin must remain.

## Local setup on Windows

Use Node.js 22.14+ and npm. Start each PowerShell terminal in the repository root. The first database or integration run downloads a MongoDB binary (about 882 MB here). No system MongoDB installation is needed.

In terminal 1 install dependencies, build the UI and start the development replica set.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
npm.cmd --prefix backend ci
npm.cmd --prefix backend run db
```

Wait for “Local replica set ready”. Keep this terminal open. Data lives in the ignored backend/.local-db directory. The local database uses loopback port 27018 without authentication. Keep this port private.

In terminal 2 run

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
npm.cmd start
```

Open http://localhost:5000. For stable sessions across terminals put a unique random key of at least 24 characters in backend/.env and omit the temporary environment override. The placeholder is rejected. If using an existing .env, check MONGODB_URI. Workspace writes require a MongoDB replica set or Atlas.

For hot reload use `npm.cmd run dev` in backend and `npm.cmd --prefix frontend run dev` from the root. Open http://localhost:5173. Vite proxies /api to port 5000. frontend/.env.example documents the default same-origin path.

## Optional demo

Use a dedicated development database. In terminal 2 after configuration and before npm start, run these commands from backend.

```powershell
$env:DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Choose demo password' -AsSecureString)).Password
npm.cmd run seed
Remove-Item Env:DEMO_PASSWORD
```

Choose at least 8 characters and at most 72 UTF-8 bytes. Sign in as alex@opsdesk.demo (Admin), sam@opsdesk.demo or kai@opsdesk.demo (Members). The transaction creates Acme Engineering, 12 incidents, comments and timeline events. It refuses to overwrite existing demo accounts.

## Architecture

React, Vite and Tailwind power the dashboard, list, details, team and profile views. frontend/src/api.js handles requests and pagination. Search titles, references and services. Filter by status, severity and assignee.

Express serves frontend/dist and /api/v1. GET /api/health reports database connectivity. Middleware checks bearer JWTs and workspace membership. Controllers validate with Zod. Mongoose schemas define unique email, membership and incident reference indexes plus workspace-scoped query indexes. The write service uses a workspace revision inside MongoDB transactions to serialize mutations. Changes, comments and activity commit together. References increment per workspace.

Open → Investigating → Resolved → Closed. Resolving and closing record server timestamps. Active includes Open and Investigating. Resolved includes Closed. Critical counts all Critical records. Mean resolution time includes all incidents with resolvedAt. See [API contracts](docs/ARCHITECTURE.md).

## Verification

From the root with dependencies installed and the UI built run

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:browser
npm.cmd --prefix frontend run build
npm.cmd --prefix backend audit
npm.cmd --prefix frontend audit
```

Jest runs the foundation suite plus a Supertest workflow in a native Node process to keep driver types outside Jest's VM. It checks authentication, roles, concurrent references, lifecycle, comments, isolation, filtering and metrics. The browser smoke test needs Microsoft Edge. Both workflows use temporary replica sets independent of .env data.

## Deployment and limitations

Run `docker build -t opsdesk .` to package the built UI and non-root Express server. Supply PORT (default 5000), MONGODB_URI for a secured replica set, JWT_SECRET and JWT_EXPIRES_IN (default 7d) via the deployment environment. Terminate HTTPS and apply auth rate limits at the reverse proxy. Monitor /api/health.

JWTs live in sessionStorage. Logout clears this tab's token. Copied tokens remain valid until expiry. Profiles are read-only. Changes from other sessions appear on reload or navigation. Member and history views load all pages. Per-workspace write serialization favors small teams. Email invitations, password reset and external paging are outside this MVP.
