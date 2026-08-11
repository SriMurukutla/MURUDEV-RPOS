# Module

Platform Foundation & Recovery System (`000-foundation`)

## Objective

Establish the dependency-free RPOS platform foundation required by all later release modules: module manifests and deterministic integration, initial tenant/settings persistence contracts, safe health/system-information APIs, a polished responsive ERP shell, and durable recovery context.

## Scope

Included:

- module manifest and validation contract;
- deterministic route/navigation/schema/test registry generation and stale-output detection;
- `Tenant`, `ModuleManifest`, and non-secret `SystemSetting` persistence foundation;
- `GET /api/health` and carefully bounded `GET /api/system-info`;
- global ERP shell, manifest-derived navigation, and foundation health/status experience;
- environment templates without secrets, recovery/current-state documentation, and recovery rehearsal;
- reviewable preview evidence requested by `CR-00001`.

Excluded: authentication, MFA, users/roles, company/location administration, catalog, inventory, pricing, tax, register/POS behavior, live payments, receipt design, deployment, and every module 001–042 capability. Do not synthesize missing prerequisites or enable deferred routes.

## Dependencies

No module dependencies. Before implementation, a human must approve or explicitly accept the database engine, schema-composition/migration convention, deployment-root constraint, system-information exposure boundary, design/accessibility baseline, and the status of the supplied proposed product/release documents.

## Owned Paths

- `modules/foundation/`
- `apps/web/src/app/erp/foundation/`
- `apps/api/src/modules/foundation/`
- `packages/db/prisma/fragments/foundation.prisma`
- `docs/modules/foundation/`

Shared generated registries, composed schema, state, and recovery artifacts may change only through the approved foundation generators. Do not hand-edit generated outputs, claim ownership of later-module paths, or access the separately cited canonical deployment project.

## Database

- Model `Tenant`, `ModuleManifest`, and `SystemSetting` with stable identifiers, timestamps, safe statuses, uniqueness, and explicit tenant ownership where applicable.
- Define classification that prevents secrets from being stored as ordinary settings.
- Validate schema composition and forward development/test migrations from an empty database after the engine is approved.
- Document upgrade/restore expectations. No production migration, destructive reset, data deletion, or unapproved rollback is authorized.

## Backend

- Create a modular NestJS foundation boundary with DTO/contract validation, services, structured safe errors, correlation IDs, and observable status without sensitive detail.
- `GET /api/health` returns minimal liveness/readiness semantics.
- `GET /api/system-info` returns only approved version/build/module-status fields. Detailed output must be development-only or fail closed until identity and authorization exist.
- Validate manifest inputs, reject duplicate IDs/routes/ownership/schema conflicts, prevent arbitrary path traversal/loading, and make generation deterministic and idempotent.

## Frontend

- Build the global ERP shell, responsive navigation, and foundation health view using shared tokens/components owned by the approved foundation architecture.
- Render only manifest-authorized navigation; mark future modules as planned/disabled without clickable dead routes.
- Support loading, empty/not-configured, healthy/success, degraded, unavailable/error, denied, stale-data, and retry/recovery states.
- Ensure server status is authoritative and messages do not overstate production readiness.

## Design Quality

- Define a coherent token system for typography, spacing, color, radii, elevation, focus, and motion.
- Use strong hierarchy, consistent navigation/status components, professional density, readable typography, and purposeful guidance; no browser-default, generic scaffold, placeholder, lorem ipsum, or decorative clutter.
- Proposed accessibility baseline is WCAG 2.2 AA pending human approval: semantic landmarks/headings, complete keyboard interaction, visible focus, labels and announcements, sufficient contrast, reduced motion, and meaning beyond color.
- Provide intentional desktop, tablet, and mobile layouts, adequate touch targets, 200% zoom/reflow, long-text resilience, and no horizontal overflow.

## API

- `GET /api/health`: stable minimal liveness/readiness response and safe degraded/unavailable behavior.
- `GET /api/system-info`: typed approved version/build/module-status response with no secrets, raw environment, internal paths, credentials, stack traces, or sensitive topology.
- Publish typed response and error contracts, status-code rules, cache policy, correlation behavior, and compatibility/versioning notes.
- No business CRUD or later-module API may be added.

## Authorization

- Public liveness, if approved, exposes only the minimum health signal.
- Detailed operational/system information must fail closed or be limited to an explicitly approved development/test configuration until module 001 supplies authentication and module 004 supplies permissions.
- Do not trust browser-supplied tenant identifiers and do not create a substitute identity/authorization system.
- Define the named permission contract for future protected detail without falsely claiming it is enforceable before prerequisites exist.

## Validation

- Validate API inputs/outputs at boundaries and manifest/configuration files against explicit schemas.
- Reject unknown/duplicate module IDs, routes, permission names, owned paths, schema identifiers, malformed versions, unsafe paths, and unsupported statuses.
- Enforce database constraints and settings classification. Generation must be deterministic across repeated runs.
- Safe validation errors must identify corrective action without revealing sensitive details.

## Audit

- Define the shared audit-event contract: actor when known, tenant, action, target, timestamp, outcome, correlation/request ID, and safe before/after data.
- Audit material foundation configuration/manifest mutations and generation outcomes where applicable.
- Before identity exists, use an explicit system actor for approved automated actions; never fabricate a user identity.
- Audit output is append-oriented and must exclude secrets, credentials, tokens, raw environment values, and sensitive infrastructure data.

## Tests

- Unit: manifest/schema validation, duplicate/conflict rejection, deterministic generation, status mapping, safe settings classification, and error normalization.
- API/contract: liveness/readiness, degraded/unavailable cases, approved system fields, safe errors, correlation IDs, cache behavior, and disclosure/denial boundaries.
- Database: schema validation, empty-database development/test migration, constraints, and tenant isolation for tenant-owned data after engine approval.
- Integration: manifest-to-route/navigation/schema/test registries, repeated-generation idempotency, stale-artifact failure, and recovery rehearsal without chat history.
- Frontend: shell/navigation behavior, disabled future routes, every required state, keyboard operation, and accessible names/announcements.
- Gates: repository-defined formatting check, typecheck, lint, unit, API, integration, tenant-isolation/denial as applicable, smoke, schema/migration validation, generation cleanliness, security/static checks, and production build.

## Visual Tests

- Baseline the shell and health page at 390×844, 768×1024, and 1440×900.
- Cover loading, empty/not-configured, healthy, degraded, unavailable/error, access denied, retry/recovered, long content, expanded/collapsed navigation, visible keyboard focus, and reduced-motion states.
- Run automated accessibility checks and human checks for contrast, focus order, semantics, 200% zoom/reflow, touch targets, truncation, and horizontal overflow.
- Retain screenshots and review notes. A human must approve intentional baseline updates; visual tests may not be weakened to accept regressions.

## Preview Requirements

- Provide exact repository-declared commands for a reviewer to start the approved development/test environment, validate/generate artifacts, run gates, and open the preview. Do not require this planning batch to install dependencies.
- Supply secret-free example configuration and non-sensitive seeded test state.
- Demonstrate all health states and responsive viewports, keyboard-only operation, visible focus, reduced motion, and safe API responses.
- Retain screenshots, test/build exit evidence, redacted API examples, generated-artifact cleanliness, and a documented recovery rehearsal.
- Label undeveloped modules and production limitations clearly. These requirements implement the reviewable-output intent of `CR-00001` without expanding product behavior.

## Integration

- `modules/foundation/module.json` is the source of truth for this module's routes, permissions, schema fragment, APIs, tests, dependencies, owned paths, and implementation status.
- Generators compose central registries/schema/state deterministically; parallel hand-maintained module lists are forbidden.
- Define versioned shared contracts for module IDs, lifecycle statuses, route/navigation entries, permissions, API errors, audit events, money/time readiness, and generation diagnostics.
- Do not register, expose, or enable modules 001–042. Publish the foundation contracts they will consume only after human review.

## Definition of Done

- Scope is confined to module 000 owned paths and approved generated artifacts.
- Manifest, schemas, contracts, APIs, ERP shell, navigation, recovery documents, and generators meet this module specification.
- API responses are safe and typed; detailed system information fails closed until its approved authorization boundary exists.
- Database schema/migrations validate non-destructively for the human-selected engine.
- All required functional, security, tenant, integration, accessibility, visual, build, and recovery checks pass with retained evidence.
- The preview is polished and reviewable on mobile, tablet, and desktop, including loading, empty, error, denied, degraded, and success/recovery states.
- Documentation states routes, permissions, entities, contracts, test/preview commands, recovery procedure, assumptions, decisions, and limitations.
- No critical/high release-blocking security defect remains.
- An independent human accepts the implementation evidence; the implementer does not approve its own work.

## Forbidden Actions

- modifying another project
- bypassing tests
- bypassing human batch approval
- destructive database actions without approval
- accessing credentials unnecessarily
- lowering quality to make tests pass
- approving its own work
- installing dependencies or deploying as part of this planning task
- implementing, registering, or enabling modules 001–042
- inventing authentication, company, location, catalog, inventory, pricing, tax, register, POS, payment, or document behavior
- hand-editing generated artifacts or maintaining competing module registries
- exposing secrets, raw environment values, private paths, stack traces, credentials, or sensitive infrastructure details
- running production migrations, destructive resets, history rewrites, or autonomous development
