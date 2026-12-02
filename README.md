# Multi-Tenant CRM — Roles & Permission Management System

A multi-tenant CRM application with configurable permission templates and record-level lead visibility. Only `OWNER` is a system-level membership type; all other team member permissions are defined dynamically through organisation-owned permission templates and enforced on the backend on every request.

---

## Project Overview

Different organisations require different access boundaries for their sales teams. Instead of hardcoding fixed roles (such as Junior Caller, Senior Caller, or Manager), organisation owners can create, edit, delete, and assign reusable permission templates without changing application code.

### Key Capabilities
- **Multi-tenancy & Tenant Isolation:** Independent organisations (`Organization`) with strict `organizationId` scoping on every database query. Cross-organisation reads, writes, or assignments are rejected.
- **Configurable Permission Templates:** Owners can create and update templates with granular lead permissions (`view`, `create`, `edit`, `delete`, `assign`, `export`) and record-level visibility (`ASSIGNED` or `ALL`).
- **RBAC Audit Log & Access Preview:** Owners can inspect each team member's effective live permissions and review an organisation-scoped audit trail of template creations, edits, deletions, and member assignments.
- **Live Next-Request Enforcement:** Permission configurations are never embedded in JWT claims. Each protected API request resolves the caller's active membership and latest permission template directly from MongoDB, so template updates take effect immediately on the next request.
- **Lead Management & Activity Timeline:** Listing, search, status filtering, pagination, creation, editing, deletion, team member assignment, CSV export, and a per-lead activity timeline—all respecting both action permissions and `ASSIGNED` / `ALL` visibility.

---

## Tech Stack & Design Decisions

- **Frontend:** React, TypeScript, Vite (`frontend/`)
- **Backend:** Node.js, Express, strict TypeScript (`backend/`)
- **Database:** MongoDB with Mongoose (`backend/src/modules/*/*.model.ts`)
- **Validation & Security:** Zod request schemas, `bcrypt` password hashing, `jsonwebtoken` (short-lived identity-only bearer tokens)
- **Testing:** Node built-in test runner with `tsx` (`npm test`)

### Why MongoDB?
MongoDB + Mongoose was chosen as a flexible document store for permission configurations (`permissions.leads`) and multi-tenant CRM records while enforcing strict schema validation at both the Mongoose model layer and Zod API boundary. Tenant-scoped compound indexes (e.g., on `organizationId` + identity/slug/assignee fields) ensure fast, isolated queries.

---

## Database Schema Overview

All tenant-owned data lives in MongoDB collections defined in `backend/src/modules/`:

1. **`organizations`** (`organization.model.ts`): `name`, `slug` (unique).
2. **`users`** (`user.model.ts`): `name`, `email` (unique), `passwordHash`.
3. **`memberships`** (`membership.model.ts`): Links `userId` and `organizationId` (unique pair), `membershipType` (`OWNER` | `MEMBER`), `permissionTemplateId` (nullable ref to `PermissionTemplate`), `status` (`ACTIVE` | `INVITED` | `SUSPENDED`).
4. **`permissiontemplates`** (`permission-template.model.ts`): `organizationId`, `name` (unique per org), `description`, `permissions.leads` (`view`, `create`, `edit`, `delete`, `assign`, `export`, `visibility: 'ASSIGNED' | 'ALL'`).
5. **`leads`** (`lead.model.ts`): `organizationId`, `name`, `email`, `phone`, `company`, `status` (`NEW` | `CONTACTED` | `QUALIFIED` | `CONVERTED` | `LOST`), `assignedToMembershipId`, `createdByMembershipId`.
6. **`leadactivities`** (`lead-activity.model.ts`): `organizationId`, `leadId`, `actorMembershipId`, `actorName`, `actorEmail`, `action` (`CREATED` | `UPDATED` | `STATUS_CHANGED` | `ASSIGNED`), `summary`, `createdAt`.
7. **`rbacauditlogs`** (`rbac-audit-log.model.ts`): `organizationId`, `actorMembershipId`, `actorName`, `actorEmail`, `action` (`TEMPLATE_CREATED` | `TEMPLATE_UPDATED` | `TEMPLATE_DELETED` | `TEMPLATE_ASSIGNED`), `targetType`, `targetId`, `targetName`, `summary`, `createdAt`.

Dummy seed data (organisations, templates, demo users, and sample leads with initial activity entries) is provided in `backend/src/scripts/seed.ts`.

---

## Local Setup Instructions

### Prerequisites
- **Node.js 20+** and **npm**
- **MongoDB** running locally (e.g., `mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

### 1. Install dependencies
From the repository root:

```bash
npm install
```

### 2. Configure environment variables
Copy `backend/.env.example` to `backend/.env` and set your MongoDB URI and a private `JWT_SECRET` (at least 32 characters):

```bash
cp backend/.env.example backend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
```

Required variables in `backend/.env`:
- `NODE_ENV` — `development` | `test` | `production` (default: `development`)
- `PORT` — API server port (default: `4000`)
- `MONGODB_URI` — MongoDB connection string
- `JWT_SECRET` — Secret key for signing JWTs (minimum 32 characters)

### 3. Seed demo organisations and users
```bash
npm run seed
```

### 4. Start the application
```bash
npm run dev
```

- **Frontend (Vite):** `http://localhost:5173` (proxies `/api` requests to the backend)
- **Backend (Express):** `http://localhost:4000` (health check at `GET /api/health`)

To run backend and frontend in separate terminals (from the repository root):
```bash
npm run dev:api
npm run dev:web
```

Or inside each package directory:
```bash
cd backend && npm run dev
cd frontend && npm run dev
```

---

## Demo Login Details

Running `npm run seed` creates two isolated organisations and six demo accounts (also available directly via the **Demo accounts** drawer on the sign-in page):

| Organisation | Membership | Email | Password |
| --- | --- | --- | --- |
| ABC Technologies | Owner | `ava.owner@abc-technologies.example.com` | `Ava-Owner-CRM-26!` |
| ABC Technologies | Member | `noah.member@abc-technologies.example.com` | `Noah-Member-CRM-26!` |
| ABC Technologies | Member | `mia.member@abc-technologies.example.com` | `Mia-Member-CRM-26!` |
| ABC Technologies | Member | `kabir.member@abc-technologies.example.com` | `Kabir-Member-CRM-26!` |
| XYZ Solutions | Owner | `oliver.owner@xyz-solutions.example.com` | `Oliver-Owner-CRM-26!` |
| XYZ Solutions | Member | `ella.member@xyz-solutions.example.com` | `Ella-Member-CRM-26!` |

---

## Scripts & Verification

Run from the repository root:

- `npm run dev` — Start both API and Vite dev servers concurrently
- `npm run typecheck` — Run TypeScript type checks for both `backend` and `frontend`
- `npm run build` — Build both `backend` (`tsc`) and `frontend` (`tsc --noEmit` + `vite build`)
- `npm test` — Run backend integration & validation tests (`backend/src/test/*.test.ts`) covering auth, tenant isolation, privilege-escalation prevention, live template updates, `ASSIGNED` vs `ALL` visibility, and CSV export
- `npm run seed` — Populate MongoDB with the demo organisations, templates, and users

---

## API Endpoints Overview

- **Auth:** `POST /api/auth/login`, `GET /api/auth/me`
- **Permission Templates & Audit (Owner only):** `GET /api/permission-templates`, `POST /api/permission-templates`, `PATCH /api/permission-templates/:templateId`, `DELETE /api/permission-templates/:templateId` *(blocked with 409 if assigned to any member)*, `GET /api/rbac-audit-logs`
- **Memberships:** `GET /api/memberships` *(includes effective permission preview)*, `PATCH /api/memberships/:membershipId/permission-template` *(Owner only)*
- **Leads & Activity Timeline:** `GET /api/leads`, `GET /api/leads/:id`, `GET /api/leads/:id/activities`, `POST /api/leads`, `PATCH /api/leads/:id`, `DELETE /api/leads/:id`, `PATCH /api/leads/:id/assign`, `GET /api/leads/export`

---

## Security Notes

- Access tokens are kept in memory on the client (not `localStorage` or `sessionStorage`).
- Request bodies cannot override `organizationId`, `membershipType`, or permissions.
- Every lead read, search, edit, delete, assignment, and CSV export enforces both the user's live permission flags and `ASSIGNED` / `ALL` visibility on the server.
