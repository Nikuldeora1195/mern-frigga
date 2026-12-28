# OpsDesk

Incident management for engineering and IT teams. Register, create a workspace and invite teammates using a private link. Members can triage incidents, assign owners, comment and follow the audit history. Admins can rename the workspace, change roles and remove members. Reassign incidents before removing an owner. The last admin must remain.

## Invitations and sessions

In Team, choose **Invite member**, specify the intended email and role, then generate and copy the link. Send it privately through a trusted channel after confirming the recipient's identity. Only the creation dialog shows the link. A replacement invalidates the previous link for that workspace and email. Revoke unused links from Team. Removing or demoting the issuing admin also invalidates their pending invitations.

The recipient opens the link, registers or signs in with the matching email, then explicitly accepts. Use **Switch account** if needed. Links expire after 24 hours and work once. The link fragment carries a secret. Keep links out of logs, screenshots and shared browser history. OpsDesk stores only its SHA-256 digest. Registration and manual delivery do **not** independently verify email ownership. Anyone who controls both the matching account and the link could accept it. Review existing memberships on upgrade, since invitations do not retroactively verify them.

JWTs are held in sessionStorage and backed by separate expiring MongoDB sessions. Successful logout invalidates the current session, including copies of its bearer token. Other sessions remain valid. Users must sign in again after upgrading from stateless JWTs. If the logout request fails, local sign-out alone cannot revoke a copied token.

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

Open → Investigating → Resolved → Closed. Resolving and closing record server timestamps. Active includes Open and Investigating. “Resolved or closed” includes both terminal and resolved incidents. Critical counts all Critical records. Mean resolution time includes all incidents with resolvedAt. Incident deletion is not implemented. Affected service is optional. Editing sends changed fields and the loaded revision. On a conflict, copy any draft you want to keep before refreshing and reapplying it. Repeating the current status with a current revision is a no-op. See [API contracts](docs/ARCHITECTURE.md).

## Verification

From the root with dependencies installed and the UI built run

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:browser
npm.cmd --prefix frontend run test:browser
npm.cmd --prefix frontend run build
npm.cmd --prefix backend audit
npm.cmd --prefix frontend audit
```

Jest runs the foundation suite plus a Supertest workflow in a native Node process to keep driver types outside Jest's VM. It checks authentication, roles, concurrent references, lifecycle, comments, isolation, filtering and metrics. Both browser suites need Microsoft Edge and dependencies installed in both directories. The frontend suite (also available as `npm.cmd --prefix backend run test:ui`) exercises real sessions, invitation acceptance, conflicting edits, roles, filters and responsive layouts. Database tests and browser runs use temporary replica sets independent of .env data.

## Deployment and limitations

Run `docker build -t opsdesk .` to package the built UI and non-root Express server. Supply PORT (default 5000), MONGODB_URI for a secured replica set, JWT_SECRET and JWT_EXPIRES_IN (default 8h) via the deployment environment. Terminate HTTPS and apply auth rate limits at the reverse proxy. Monitor /api/health.

Login and registration share a per-client limit of 20 requests per 15 minutes. Configure AUTH_RATE_LIMIT and AUTH_WINDOW_MS (default 900000, range 1000–86400000). The limiter uses process memory and the direct peer address. Restarts reset counts and replicas do not share them. Behind a proxy, clients can share its quota. Enforce client-specific limits at a trusted edge and review proxy addressing before deployment. The API returns 429 with Retry-After on exhaustion.

Profiles are read-only. Changes from other sessions appear on reload or navigation. Member and history views load all pages. Per-workspace write serialization favors small teams. Automatic email delivery, password reset and external paging are outside this MVP. Registration errors use neutral wording, but success and duplicate registration remain distinguishable.
