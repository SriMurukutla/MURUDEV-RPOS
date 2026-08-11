# Next Development Plan

## Objective

Deliver batch `RPOS-0.1.0-B01` as the dependency-free Platform Foundation & Recovery System (`000-foundation`) only. Establish the manifest-driven project skeleton, relational foundation contracts, health/system-information API contracts, polished ERP shell, deterministic generated state, and recovery documentation needed by every later release module.

This is a planning artifact, not implementation approval. No development may begin until a human approves the batch and resolves or explicitly accepts the blocking decisions listed below.

## Why This Batch Is Next

- No modules are recorded complete, and module 000 is the first release module with no prerequisites.
- Modules 001–011 depend directly or transitively on foundation, so selecting any of them now would violate dependency order.
- A one-module batch keeps foundational architecture, schema composition, design-system direction, and recovery behavior small enough for meaningful human review.
- It provides a visible increment: a professional responsive ERP shell with navigation and system-health presentation, backed by real health/system-information contracts.
- Owner request `CR-00001` asks for the necessary changes and an output that can be checked. Its wording does not authorize new product behavior; this batch addresses it through explicit preview and evidence requirements without changing release scope.

## Modules

1. `000-foundation` — Platform Foundation & Recovery System. Queue specification: `output/queue/000-foundation.md`.

No other module is authorized in this batch. Identity, company, locations, access control, catalog, inventory, pricing, tax, registers, and POS remain queued behind their prerequisites.

## User Visible Outcome

After implementation and only in an approved development/test environment, a reviewer can open a coherent ERP shell, see product/navigation structure, inspect live service and build/system status, observe clear healthy/degraded/unavailable states, and exercise responsive and keyboard-accessible navigation. Unimplemented modules must not appear enabled or imply working functionality.

## Backend Changes

- Add the foundation NestJS module and typed `GET /api/health` and `GET /api/system-info` contracts.
- Separate public liveness information from authenticated or permission-controlled operational detail; do not expose secrets, environment values, internal paths, dependency credentials, or sensitive topology.
- Define stable error, correlation-ID, status, and version/build metadata conventions for later modules.
- Add deterministic manifest validation and generated registry/state/recovery workflows.

## Database Changes

- Introduce the initial Prisma fragment for `Tenant`, `ModuleManifest`, and `SystemSetting`, subject to the human-approved database engine and composition/migration conventions.
- Define tenant ownership, unique constraints, timestamps, safe status semantics, and non-secret settings classification.
- Create forward-only development/test migration planning and empty-database validation; do not run production migrations or destructive resets.
- Do not store secrets in `SystemSetting`; secret storage and injection remain deployment concerns.

## Frontend Changes

- Create the global ERP application shell, foundation/health view, and manifest-derived module navigation.
- Display disabled/planned modules honestly and prevent navigation to undeveloped routes.
- Consume typed backend contracts and provide skeleton/loading, empty/not-configured, degraded, unavailable/error, access-denied, and recovery/success states.
- Provide responsive desktop, tablet, and mobile navigation with efficient keyboard operation and no horizontal overflow at supported widths.

## UX / Visual Quality

- Establish reusable design tokens for color, typography, spacing, radii, elevation, focus, and motion; use a deliberate product identity rather than browser-default or placeholder styling.
- Use a clear information hierarchy, restrained density, consistent cards/status indicators/navigation, readable line lengths, and purposeful empty/error guidance.
- Meet WCAG 2.2 AA as the proposed baseline pending human confirmation: semantic landmarks, logical headings, visible focus, keyboard access, appropriate labels, sufficient contrast, reduced-motion support, and announcements for changing service status.
- Maintain touch targets and layouts suitable for desktop, tablet, and mobile. Do not hide critical health meaning by color alone.
- No lorem ipsum, dead controls, generic scaffold branding, misleading success state, or enabled navigation for incomplete modules.

## Security

- Health exposure defaults to the minimum needed for liveness; detailed system information requires authenticated, server-derived tenant context and a named permission once identity enforcement is available. Before module 001 exists, detailed endpoints must be development-only or fail closed.
- Validate all manifest/configuration inputs, normalize safe errors, rate-limit where appropriate, and prevent path traversal or arbitrary file loading by generators.
- Never return or log secrets, credentials, raw environment values, stack traces, private filesystem paths, or sensitive infrastructure details.
- Add denial and information-disclosure tests. Do not invent substitute authentication inside foundation.

## Tests

- Unit tests for manifest parsing/validation, registry generation, status mapping, settings classification, and deterministic output.
- API/contract tests for liveness, readiness/degraded behavior, safe errors, response schemas, correlation IDs, and disclosure boundaries.
- Database schema/migration validation from an empty development/test database once the engine is approved; tenant constraint tests for tenant-owned records.
- Generator idempotency and stale-artifact detection tests; recovery rehearsal from documented inputs without chat history.
- Frontend component, navigation, loading/error/denied, accessibility, and responsive behavior tests.
- Required gates: format/check as repository-defined, typecheck, lint, unit, API, integration, tenant-isolation/denial where applicable, smoke, schema validation, deterministic-generation check, and production build.

## Visual Tests

- Capture reviewed baselines for the ERP shell and health view at representative mobile (390×844), tablet (768×1024), and desktop (1440×900) viewports.
- Cover healthy, degraded, unavailable/error, loading, empty/not-configured, access-denied, long-content, active navigation, collapsed mobile navigation, keyboard focus, and reduced-motion states.
- Run automated accessibility checks and inspect contrast, zoom/reflow at 200%, text truncation, touch targets, focus order, and absence of horizontal overflow.
- Retain screenshots and a short review checklist as batch evidence. Baseline updates require human review and must not conceal regressions.

## Risks

- **Overall risk: high.** Foundation choices constrain every later module, while the supplied specification and release target still label themselves proposed and identify unresolved architecture/policy decisions.
- Prisma fragment composition could create invalid cross-module relations or duplicate ownership unless its contract is decided now.
- A public system-information endpoint could disclose exploitable deployment detail.
- A shell created before identity/access control could accidentally imply authorization or expose detailed operational status.
- Generated artifacts can drift unless generation is deterministic and CI/check workflows reject stale outputs.
- The canonical deployment root cited by the specification is outside this project and is not authorized for access by this batch.

## Destructive Changes

None authorized. `destructiveChanges` is false. No production migration, schema/data deletion, reset, history rewrite, credential rotation, or access to another project is part of this batch. Any destructive database action requires a separate explicit human approval identifying the environment, migration, backup, restore test, and rollback approach.

## Preview / Test Instructions

The implementation handoff must document repository-declared commands (without inventing or installing dependencies) for a human reviewer to:

1. Start the approved development/test database and application configuration using secret-free templates.
2. Validate schema composition, migrations, manifests, generated registries, and regenerated recovery/current-state artifacts.
3. Run all required quality gates and save their exit status/evidence.
4. Open the ERP shell and health view using seeded non-sensitive development/test data.
5. Exercise healthy, degraded, unavailable, loading, empty, denied, and recovery paths at mobile, tablet, and desktop viewports.
6. Verify keyboard-only use, visible focus, 200% zoom/reflow, contrast, reduced motion, and safe endpoint responses.
7. Review the retained screenshots, API examples with secrets redacted, recovery rehearsal record, and known-limitations list.

These preview requirements are the scoped interpretation of `CR-00001`. They do not permit deployment, dependency installation by this planning task, or implementation of later modules.

## Definition of Done

- Only module 000 scope is implemented and its owned paths plus approved generated outputs are changed.
- The manifest declares its routes, API contracts, permissions, schema fragment, tests, dependencies, and status; generated outputs are deterministic and current.
- The shell and health experience meet the stated responsive, accessibility, state, and visual-quality requirements and have human-reviewable visual evidence.
- Health/system-information contracts are typed, tested, fail safely, and disclose no sensitive configuration.
- The approved database choice and composition convention are reflected in validated, non-destructive development/test migrations.
- Required automated gates and recovery rehearsal pass with retained evidence; no critical/high release-blocking security defect remains.
- Documentation records assumptions, limitations, preview steps, recovery steps, and the fact that modules 001–011 remain unavailable.
- An independent human reviews the evidence and accepts or rejects the batch. The implementing agent does not approve its own work.

## Human Approval Notes

Human approval is required before implementation. At minimum, the approver must:

- confirm that the currently “Proposed” master specification and release target are approved inputs, or supply the actually approved revisions;
- choose the relational database engine and approve schema-fragment composition, migration, backup/restore, and local/external-drive development policy;
- decide what `GET /api/system-info` may reveal before authentication exists and approve the fail-closed/development-only boundary;
- approve the initial design direction, WCAG 2.2 AA target, supported browser/device viewport matrix, and performance expectations;
- confirm the canonical project/deployment root without authorizing access to another project;
- confirm that the preview evidence described above satisfies `CR-00001`; and
- assign an independent reviewer. Approval of this plan is not approval of implementation results or a production release.
