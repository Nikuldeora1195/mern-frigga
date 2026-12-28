# OpsDesk

OpsDesk helps small engineering and IT teams respond to service incidents. When a checkout request starts timing out, responders can see who owns the issue, what changed, and which mitigation the team has already tried. The incident, discussion and change history stay together through resolution.

![Workspace overview with incident counts, severity distribution, status and recent incidents](docs/screenshots/dashboard.png)

[Dark mode](docs/screenshots/dark.png) · [Incident list](docs/screenshots/incidents.png) · [Team management](docs/screenshots/team.png) · [Mobile view](docs/screenshots/mobile.png)

## Run locally with Docker

Use Docker Desktop with Linux containers and Compose v2. Run the PowerShell commands from the repository root. The first command creates a temporary signing key without displaying it.

```powershell
$env:JWT_SECRET = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
docker compose up --build --wait
Invoke-RestMethod http://127.0.0.1:5000/api/health
```

Open [OpsDesk](http://127.0.0.1:5000), register and create a workspace. The [Compose configuration](compose.yaml) starts the app and a private, single-node MongoDB 7 replica set. It waits for a writable primary before starting the app. If port 5000 is busy, set `$env:OPSDESK_PORT` before startup and adjust the URL.

Run `docker compose down` in the same shell to stop the stack. The database volume persists. Keep the signing key stable between starts to retain sessions. This setup is for local use only.

## Incident workflow

1. Create an incident with a title, impact description, severity and optional service and assignee. Each workspace issues its own references, such as `INC-0001`.
2. Find it by reference, title or service. Combine status, severity and assignee filters. Returning from details restores the list position and filters.
3. Assign an owner, post updates and advance **Open → Investigating → Resolved → Closed**. The server records resolution and closure times. Repeating the current status at the current revision is a no-op. Closed is terminal. There is no deletion action.
4. Review all-time workspace metrics. Active counts Open and Investigating. Critical includes all statuses. Average resolution time measures creation to resolution for records with a resolution timestamp.

![Incident details with the next valid action, owner, discussion and activity timeline](docs/screenshots/detail.png)

All six screenshots come from the running app with the synthetic Acme Engineering dataset.

## Architecture

React 18, Vite, Tailwind CSS and Lucide provide the responsive light and dark interfaces. Node.js, Express, Zod and Mongoose 9 serve the API and persist data in MongoDB. The production image serves the compiled UI and API from one origin.

```mermaid
flowchart LR
  UI[React client] -->|JSON and bearer JWT| API[Express /api/v1]
  API --> Access[Session and workspace checks]
  Access --> Controllers[Controllers and Zod validation]
  Controllers -->|Reads| Models[Mongoose models]
  Controllers -->|Workspace writes| Tx[Transaction service]
  Tx --> Models
  Models --> DB[(MongoDB replica set)]
```

- **Workspace isolation.** The API checks membership and scopes resource queries to the workspace. Assignees must belong to it. Admins manage access and settings. The last admin cannot leave or be demoted. Reassign a member's incidents before removal.
- **Invitations.** In Team, generate a link for an email and role. Copy it once and deliver it privately. The recipient signs in with that email and accepts. Only a SHA-256 digest of the random token is stored. Links expire after 24 hours, work once and can be revoked. Reissuing a link or removing the issuing admin's privileges invalidates the old link.
- **Authentication.** Passwords use bcrypt. JWTs in session storage reference expiring server-side sessions. Successful logout revokes only that session, including copies of its token. Authentication storage failures return a server error instead of invalidating credentials.
- **Concurrent edits.** The client sends changed fields and the incident revision. A stale revision returns HTTP 409 and preserves the draft. Copy any changes you want to keep before refreshing. Workspace transactions commit changes and activity together, including comments, assignments, severity, status and content edits.

See the [API and data contracts](docs/ARCHITECTURE.md) for request formats, indexes and permission rules.

| Directory | Contents |
| --- | --- |
| [backend/src](backend/src) | Server, auth, controllers, schemas, transactions and seed |
| [backend/tests](backend/tests) | Jest, Supertest, database workflows and browser smoke test |
| [frontend/src](frontend/src) | React screens, shared UI, styles and API client |
| [frontend/tests](frontend/tests) | Multi-session Edge regression suite |
| [docs](docs) | Architecture, development record, review and screenshots |

## Native installation and demo

Use Node.js 22.14+ and npm. These examples use Windows PowerShell. Start both terminals at the repository root. The database helper downloads a MongoDB binary on first use and stores local data in `backend/.local-db`. Keep the unauthenticated loopback port 27018 private.

**Terminal 1** — install dependencies, build the client and leave the replica set running.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
npm.cmd --prefix backend run db
```

**Terminal 2** — after “Local replica set ready”, configure the API. Check any existing [backend environment](backend/.env.example) points to the intended development database.

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

Optionally seed a dedicated development database **before** starting the server. Choose 8 or more characters, up to 72 UTF-8 bytes. The seed rejects production mode and refuses to overwrite demo accounts.

```powershell
$env:DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Demo password' -AsSecureString)).Password
try { npm.cmd run seed } finally { Remove-Item Env:DEMO_PASSWORD }
```

Run `npm.cmd start` in terminal 2. Open [the app](http://127.0.0.1:5000). The seed creates 12 incidents with comments and activity. Sign in with your chosen password as `alex@opsdesk.demo` (Admin), `sam@opsdesk.demo` or `kai@opsdesk.demo` (Members).

For hot reload, use `npm.cmd run dev` in backend and `npm.cmd --prefix frontend run dev` from the root in another terminal. Vite proxies `/api` to port 5000.

## Configuration and production startup

| Variable | Purpose or default |
| --- | --- |
| `MONGODB_URI` | Required. Use a replica set or Atlas for transactions. |
| `JWT_SECRET` | Required. Use a unique high-entropy key of at least 24 characters. The example placeholder is rejected. |
| `JWT_EXPIRES_IN` | Session lifetime, default `8h` |
| `PORT` | Express port, default `5000` |
| `AUTH_RATE_LIMIT`, `AUTH_WINDOW_MS` | Login and registration share 20 requests per client per 900000 ms by default. |
| `VITE_API_BASE_URL` | Build-time API base, default `/api`. See [frontend example](frontend/.env.example). |
| `DEMO_PASSWORD` | Native development seed only |
| `OPSDESK_PORT` | Local Compose host port, default `5000` |

The [Dockerfile](Dockerfile) builds the UI, installs only production backend dependencies and runs as the non-root Node user. For a production-style start, inject `MONGODB_URI` and a stable `JWT_SECRET` into the shell through a secret manager. Use an authenticated replica set reachable from the container and terminate HTTPS at a reverse proxy.

```powershell
docker build -t opsdesk:release .
docker run -d --name opsdesk -p 127.0.0.1:5000:5000 --env MONGODB_URI --env JWT_SECRET opsdesk:release
Invoke-RestMethod http://127.0.0.1:5000/api/health
```

The health endpoint reports 200 when MongoDB is connected and 503 otherwise. The local Compose check also exercised transactional writes. No public deployment was performed.

## Verification

Install both dependency trees first. The browser suites require Microsoft Edge and a current frontend build. Database tests and browser runs use disposable replica sets.

| Command from repository root | Release check |
| --- | --- |
| `npm.cmd --prefix backend test` | 11 tests passed across 3 Jest suites |
| `npm.cmd --prefix frontend run build` | Production build passed |
| `npm.cmd --prefix backend run test:browser` | Edge smoke test passed |
| `npm.cmd --prefix frontend run test:browser` | Edge workflow suite passed, including invitations and conflicting edits |
| `npm.cmd --prefix backend audit` | 0 vulnerabilities reported |
| `npm.cmd --prefix frontend audit` | 0 vulnerabilities reported |
| `docker compose up --build --wait` | Both services healthy. Registration, workspace and incident creation returned 201. |

## Limitations

Manual invitations do not independently verify email ownership. Confirm the recipient before sharing links. Registration outcomes can still reveal whether an email is registered. Rate limits are process-local and use the direct peer address. Apply client-specific limits at a trusted proxy for deployments with multiple instances or shared proxy addresses.

The UI refreshes on navigation or reload. Member and history views load all pages, and writes serialize per workspace. The design targets small teams. Profiles are read-only. Automated email, password recovery and external paging are outside the current scope.

## Development record

Prepared for the Frigga Cloud Labs MERN assessment. See [CodeZero usage](docs/CODEZERO_USAGE.md) and the [original engineering review](docs/reviews/CODEZERO_ENGINEERING_REVIEW.md). The review describes commit `7909a66` before the security and concurrency fixes.
