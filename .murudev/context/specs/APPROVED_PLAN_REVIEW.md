# RPOS Plan Review

This is a concise review aid. It does not approve the proposed plan.

## Source Documents Processed

- `input/RPOS_MASTER_DEVELOPMENT_PLAYBOOK.md`
- `input/RPOS_Terminal_Only_Modular_Development_Playbook_v1.md`

The files are byte-for-byte identical; their duplicate requirements were consolidated.

## Proposed Architecture

A TypeScript monorepo: Next.js web UI, modular NestJS API, Prisma-composed relational schema, shared contracts, module-owned paths, manifest-driven generated integration, local Git checkpoints, and generated current-state/resume documents. Server-side tenant scoping, RBAC, validation, audit, and idempotent operational actions are cross-cutting requirements.

## Proposed Module Count

43 modules, numbered continuously 000–042.

## Proposed Initial Release Version

RPOS 0.1.0.

## Modules Included in First Release

- 000 Platform Foundation & Recovery System
- 001 Authentication, Login & Session Security
- 002 Company & Legal Entity Management
- 003 Stores, Branches, Warehouses & Business Units
- 004 Users, Employees, Roles & Permissions
- 005 Product, Goods & Services Master
- 006 Categories, Brands, UOM, SKU & Barcode
- 007 Inventory & Stock Ledger
- 008 Pricing, Discounts, Promotions & Loyalty
- 009 Worldwide Tax Configuration & Calculation Adapter
- 010 POS Registers, Cash Drawer & Shifts
- 011 Point of Sale

## Deferred Capabilities

Modules 012–042: CRM, extended sales/fulfillment, real payments, document designer, suppliers/procurement/accounting/expenses/workforce, WMS, industry packs, omnichannel/ecommerce/logistics, assets/quality/returns, notifications/workflow/reporting/AI/i18n, SaaS/founder/support/integrations/security-compliance consolidation, and final lifetime integration/release.

## Ambiguities

- Database engine and migration/rollback tooling details.
- Session/token architecture, MFA methods, recovery policy, and identity provider choices.
- Exact tax jurisdictions/providers and whether 0.1.0 is a non-certified demonstration or production fiscal release.
- Money, rounding, discounts, returns, register variance, and stock costing policies.
- Production platform, CI, remote repository, environments, observability, backup targets, RPO/RTO, and SLOs.
- Supported browsers, POS hardware, barcode scanners/printers, offline mode, accessibility standard, and performance targets.
- Data retention, privacy rights, audit immutability, and compliance jurisdictions.

## Contradictions

- “Global ERP” is asserted while full globalization is module 036 and deferred.
- The first recommended transaction requires a payment stub and receipt although payment and document modules are 014–015.
- Later-module prompts may recreate minimum missing foundations, conflicting with strict dependency sequencing and single ownership.
- A local Git checkpoint is non-negotiable, while example bootstrap/checkpoint patterns can tolerate a failed commit.

## Assumptions

- Release 0.1.0 is globalization-ready but initially uses an approved limited locale/currency set.
- POS owns a clearly labeled non-provider tender stub and basic receipt representation solely for the vertical slice; it does not process funds or replace modules 014–015.
- Modules never synthesize missing prerequisite implementations; they stop until prerequisites pass.
- The relational database and production target will be selected before foundation implementation.
- Generated files may be shared outputs, but their generators and input contracts have explicit foundation ownership.

## Human Decisions Required

1. Approve or change the 0.1.0 boundary (modules 000–011) and tender/receipt stub treatment.
2. Choose database engine, deployment topology, CI/remote Git policy, environment strategy, and supported macOS/external-drive role.
3. Approve authentication/session/MFA approach and security baseline.
4. Define initial countries, locales, currencies, tax behavior, fiscal disclaimers/certification, money rounding, and timezone policy.
5. Define inventory valuation/negative-stock/concurrency rules and register cash variance policy.
6. Select accessibility target, browser/device/hardware matrix, performance/SLO thresholds, and offline expectations.
7. Set audit/retention/privacy/compliance policy and backup RPO/RTO.
8. Decide whether customer identification is intentionally absent from 0.1.0 or whether module 012 changes release scope.
9. Assign independent module and release reviewers; implementing agents cannot approve their own work.

## Major Technical Risks

- Prisma fragment composition may produce invalid duplicate models or cross-module relation ordering without a formal composition contract.
- Tenant leaks can occur through identifiers, joins, caches, generated navigation, background jobs, or aggregate endpoints.
- POS retries/concurrency can double-charge the stub, duplicate sales, or corrupt stock/register totals without transaction and idempotency design.
- Deferring payments/documents while demonstrating a sale can create misleading production readiness unless limitations are prominent.
- External-drive dependence raises availability, corruption, performance, and backup risks; local Git alone is not disaster recovery.
- “Worldwide” tax and global ERP claims exceed defined 0.1.0 policy and validation.
- Forty-three independent modules can drift in contracts, permissions, audit event formats, and UI conventions.

## Module Sequence Summary

- 000–004: platform, identity, organization, locations, access control.
- 005–011: catalog masters, inventory, pricing, tax, register, POS vertical slice.
- 012–020: CRM, sales, payments/documents, supply chain, finance, workforce.
- 021–031: WMS, industry packs, omnichannel, logistics, assets, quality, returns.
- 032–041: notifications, workflow, reporting, AI, globalization, SaaS/platform operations, support, integrations, security/compliance.
- 042: final lifetime integration, QA, build, and release.

## Release Stopping Condition

Stop adding scope when modules 000–011 are integrated and all acceptance criteria pass. Release only after the end-to-end sale is tenant-safe, authorized, deterministic, idempotent, audited, and recoverable; deferred routes are disabled; no critical/high release blocker remains; evidence is retained; and an independent human approves.

## Safety Recommendation

Conditionally safe to approve as a planning baseline, but not safe for implementation approval until the release-boundary decision, database/deployment choices, authentication baseline, tax/money/inventory policies, and tender/receipt limitation are resolved. The plan itself must receive independent human approval.
