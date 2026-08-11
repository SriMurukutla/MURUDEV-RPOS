# Module

Stores, Branches, Warehouses & Business Units (`locations`)

## Sequence

003

## Category

identity-and-organization

## Objective

Deliver the Stores, Branches, Warehouses & Business Units capability as an independently testable, tenant-safe RPOS module.

## Scope

Included in proposed RPOS 0.1.0.

Frontend capabilities:

- Location list
- Create location
- Location details
- Warehouses
- Departments / cost centers
- Store hours

## Dependencies

company

Dependencies must be complete and their published contracts verified before implementation begins.

## Owned Paths

- `modules/locations/`
- `apps/web/src/app/erp/locations/`
- `apps/api/src/modules/locations/`
- `packages/db/prisma/fragments/locations.prisma`
- `docs/modules/locations/`

Generated integration/state files may be updated only through the shared generators and checkpoint workflow.

## Database

- Location
- Warehouse
- Department
- CostCenter
- BusinessUnit

Use tenant-scoped relational models, constraints, timestamps, safe status fields, migrations, and concurrency protection for critical records. No production migration is implied by this plan.

## Backend

Implement a NestJS module with controllers, services, DTO validation, persistence boundaries, structured errors, and idempotency where actions may be retried.

- /api/locations
- /api/warehouses
- /api/departments
- /api/cost-centers

## Frontend

Implement the declared Next.js/TypeScript pages using the shared shell and design system. Include loading, empty, success, validation, denied, and failure states as applicable. Server data is authoritative.

## API

- /api/locations
- /api/warehouses
- /api/departments
- /api/cost-centers

Publish typed request/response contracts, stable error shapes, tenant-safe lookup behavior, and pagination/filter conventions where applicable.

## Authorization

- Derive tenant/company/location scope from authenticated server context
- Enforce named permissions server-side
- Validate inputs and denial paths

Never trust a tenant, company, or location identifier supplied by the browser without server-side membership and permission checks.

## Validation

Validate DTOs at the API boundary, business invariants in services, database constraints in schema, and critical concurrency/version rules.

## Audit

Record actor, tenant, action, target, timestamp, outcome, request/correlation identifier, and safe before/after values for material mutations. Do not log secrets, credentials, or sensitive payment data.

## Tests

Add unit tests, API tests, tenant-isolation and permission-denial tests, and at least one smoke test. Run schema validation, typecheck, lint, relevant tests, integration tests, and production build before completion.

## Integration

- Declare routes, permissions, schema fragments and tests in module.json
- Consume generated registries; do not hand-maintain parallel module lists
- Run integration generation and affected contract tests

## Definition of Done

- All declared pages and APIs exist and handle failure states
- Tenant isolation and permission denial tests pass
- Schema validation, typecheck, lint, relevant tests, smoke test and production build pass
- Manifest is complete and durable project-state files are regenerated
- Documentation states routes, APIs, permissions, entities, events, test commands, assumptions, and known limitations.
- Human review is requested; the implementing agent does not approve its own work.

## Forbidden Actions

- Modifying another project.
- Accessing credentials unnecessarily.
- Destructive database operations without approval.
- Bypassing tests.
- Enabling autonomy.
- Approving the module's own review.
