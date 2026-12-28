# OpsDesk architecture and API contracts

Workspace writes require MongoDB transactions. POST /auth/logout returns 204 for authenticated users. Member creation accepts email as an alternative to userId. Incident creation and editing also accept affectedService. Incident listing supports search by title, reference and service.

## Data model

All records use immutable identifiers and UTC `createdAt` and `updatedAt` timestamps unless stated otherwise. References are IDs; applications must validate that referenced records exist and belong to the same workspace where applicable.

- **User**: normalized, trimmed lowercase email (unique index), password hash, and display name. Never return the password hash.
- **Workspace**: name and creator (User). Index creator.
- **Membership**: workspace, user, and role (`Admin` or `Member`). Unique compound index on `(workspace, user)`; index `(user, workspace)` for listing memberships.
- **Incident**: workspace, creator, optional assignee (User), title, description, severity, status, and optional `resolvedAt` and `closedAt`. Index `(workspace, status, createdAt)`, `(workspace, assignee, status)`, and `(workspace, severity, createdAt)`.
- **Comment**: workspace, incident, author (User), and body. Index `(workspace, incident, createdAt)`.
- **Activity**: workspace, incident, actor (User), event, timestamp and relevant before/after change details. Index `(workspace, incident, timestamp)`; append-only audit history.

## Access and integrity

Authentication is required except registration, login and health. Every workspace-scoped operation requires an authenticated membership and scopes both the primary query and every referenced resource to that workspace. An assignee must be a member of the incident's workspace. Admins manage workspace settings and membership; both Admins and Members may access and manage incidents in their workspace. Do not disclose cross-workspace resources: respond 404 for inaccessible resources. Restrict workspace and member administration to Admin (403 for a known workspace member lacking the role). Preserve at least one Admin per workspace. Passwords must be hashed using a suitable password hashing algorithm, and credentials and tokens must never be logged or returned in errors.

Incident statuses move only `Open` → `Investigating` → `Resolved` → `Closed`; reject other transitions with 409. Set `resolvedAt` on resolving and `closedAt` on closing, using server UTC time. Record changes and comments in activity with the actor and timestamp. Enforce authorization, validation, transitions and activity writes on the server, including under concurrent updates.

## REST API design

Business routes use `/api/v1`, JSON request and response bodies, and authenticated requests carry a bearer token. IDs are opaque strings. Successful single-resource responses use `{ "data": {...} }`; collections use `{ "data": [...], "pagination": { "page": 1, "limit": 20, "total": 0 } }`. Pagination uses positive `page` and `limit` (default 1 and 20, maximum 100). Responses omit secret fields. Required strings are trimmed and nonempty; reject unknown fields, malformed IDs, invalid enums and excessive lengths. Use bounded strings: name and title ≤ 200 characters, email ≤ 254, description and comment body ≤ 10000. Severity is `Low`, `Medium`, `High`, or `Critical`.

| Method and path | Request and response | Access |
| --- | --- | --- |
| POST `/auth/register` | `{email,password,displayName}` → 201 user and token | Public; unique normalized email |
| POST `/auth/login` | `{email,password}` → 200 user and token | Public; generic invalid-credentials error |
| GET `/auth/me` | → 200 current user | Authenticated |
| POST `/workspaces` | `{name}` → 201 workspace; creator becomes Admin | Authenticated |
| GET `/workspaces` | → 200 paginated workspaces with caller's role | Authenticated; memberships only |
| GET `/workspaces/:workspaceId` | → 200 workspace | Member |
| PATCH `/workspaces/:workspaceId` | `{name}` → 200 workspace | Admin |
| GET `/workspaces/:workspaceId/members` | → 200 paginated memberships | Member |
| POST `/workspaces/:workspaceId/members` | `{userId,role}` → 201 membership | Admin |
| PATCH `/workspaces/:workspaceId/members/:userId` | `{role}` → 200 membership | Admin |
| DELETE `/workspaces/:workspaceId/members/:userId` | → 204 | Admin |
| POST `/workspaces/:workspaceId/incidents` | `{title,description,severity,assigneeId?}` → 201 incident initially Open | Member |
| GET `/workspaces/:workspaceId/incidents` | Filters: `status`, `severity`, `assigneeId`; pagination → 200 incidents, newest first | Member |
| GET `/workspaces/:workspaceId/incidents/:incidentId` | → 200 incident | Member |
| PATCH `/workspaces/:workspaceId/incidents/:incidentId` | Partial `{title,description,severity,assigneeId,status}`; null assignee unassigns → 200 incident | Member |
| GET `/workspaces/:workspaceId/incidents/:incidentId/comments` | Pagination → 200 comments, oldest first | Member |
| POST `/workspaces/:workspaceId/incidents/:incidentId/comments` | `{body}` → 201 comment | Member |
| GET `/workspaces/:workspaceId/incidents/:incidentId/activity` | Pagination → 200 events, oldest first | Member |
| GET `/workspaces/:workspaceId/dashboard` | → 200 `{total,byStatus,bySeverity,averageResolutionMs}` | Member |

Dashboard counts include all incidents in the workspace; `byStatus` and `bySeverity` contain counts by enum value. Average resolution time is the mean of `resolvedAt - createdAt` for incidents with `resolvedAt`, in milliseconds; it is null when none have resolved. Timestamps in JSON are ISO 8601 UTC.

Errors use `{ "error": { "code": "...", "message": "...", "details": [...] } }`, with optional safe validation details. Use 400 for invalid input, 401 for missing/invalid authentication, 403 for insufficient role, 404 for missing or inaccessible resources, 409 for duplicate membership/email or invalid state transitions, and 500 for unexpected failures without internal details.

The Phase 1 `GET /api/health` endpoint is outside the versioned business API and reports application and database readiness; it is not an authorization or business endpoint.
