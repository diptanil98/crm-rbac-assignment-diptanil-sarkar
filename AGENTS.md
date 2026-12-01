# Project Engineering Rules

## Product and architecture
- Build a multi-tenant CRM using React, TypeScript, Vite, Node.js, Express, MongoDB/Mongoose, JWT, bcrypt, and Zod.
- Keep frontend and backend in root-level `frontend` and `backend` directories. Keep routes, controllers, services, models, validation, and middleware in distinct backend modules.
- Only `OWNER` is a system-level membership type. Do not add fixed business roles. Organisation owners define reusable permission templates.
- Permission keys are `leads.view`, `leads.create`, `leads.edit`, `leads.delete`, `leads.assign`, and `leads.export`; lead visibility is `ASSIGNED` or `ALL`.

## Security requirements
- Never trust organisation IDs or permissions from client input. Derive the active organisation membership from the authenticated identity and verify it on every protected request.
- Resolve the current permission template from MongoDB during each authorization request. Never put the permission configuration in JWT claims.
- Include the authenticated organisation in every tenant-owned database query. Apply `ASSIGNED` filtering to listing, search, single-record reads, edits, deletes, and exports.
- Prevent members from granting themselves permissions or assigning templates beyond owner-authorized flows.
- Validate all external request data with Zod, hash passwords with bcrypt, and load JWT/database secrets from environment variables.
- Add indexes and unique constraints for tenant-scoped identities and data where appropriate. Keep security-critical decisions documented in code.

## Engineering workflow
- Use strict TypeScript, modular code, consistent API responses, and centralized error handling.
- Implement in small milestones. Complete and verify the backend before frontend integration; run type checks and relevant tests after each implementation milestone.
- Add automated tests for critical authorization and tenant-isolation cases. Do not substitute mocks for backend behavior, leave authorization placeholders, or claim untested work is complete.
- Keep abstractions proportionate to the feature. Use meaningful Git commits when the repository is initialized and commits are requested/appropriate.
- Before each milestone, inspect the repository and its instructions. Update this file when project-specific engineering rules change.

## Milestone plan
1. Establish the monorepo layout, architecture notes, and minimal runnable TypeScript entry points.
2. Build backend foundations: configuration, Mongo connection, shared errors/responses, authentication, membership resolution, and tests.
3. Implement permission-template management and strict authorization with tenant-isolation tests.
4. Implement lead CRUD, search, assignment, visibility, and CSV export with critical access-control tests.
5. Build the React client and integrate it with the verified API; run final checks and document setup/deployment.
