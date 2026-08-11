# RPOS Master Product Specification (Proposed)

Status: Proposed for human review; not approved.

## Product Purpose

RPOS is a modular, multi-tenant global ERP and point-of-sale platform whose durable filesystem state, local Git history, module manifests, generated registries, tests, and recovery documents allow development to resume without relying on chat history. The lifetime vision spans retail, commerce, finance, workforce, industry packs, integrations, analytics, AI, and governance.

## Target Users

- Retail and hospitality operators, cashiers, managers, inventory staff, and administrators.
- Multi-company and multi-location organizations needing ERP and POS workflows.
- Finance, procurement, warehouse, workforce, support, and compliance teams in later releases.
- Platform founders/operators managing tenants, plans, support, security, and integrations.
- Developers and autonomous coding agents executing bounded modules under human review.

## Architecture

Use a TypeScript monorepo with a Next.js web application, a modular NestJS API, Prisma-managed relational persistence, shared contracts, and manifest-driven composition. Each module owns its web routes, API source, Prisma fragment, tests, documentation, and manifest. Generated navigation, module indexes, composed schema, current state, and resume context are derived artifacts. The server owns durable truth; operational UIs may poll or use real-time transport but actions must be idempotent.

The source specifies a canonical deployment/development root of `/Volumes/My4tb 1/RPOS_ERP`. This is a deployment assumption requiring human confirmation; implementations must never access another project.

## Applications and Interfaces

- Next.js ERP/POS web interface under `apps/web`, including administrative forms, dashboards, operational boards, and POS workflows.
- NestJS REST API under `apps/api`, initially health/system endpoints and tenant-scoped business endpoints.
- Prisma schema composition under `packages/db` backed by a relational database; the exact database engine is unresolved.
- Terminal-only developer/recovery interface with integration, state generation, checkpoint, and resume workflows.
- Later: webhooks, API keys, ecommerce/marketplace, communications, delivery, AI, and founder/support consoles.

## Major Capabilities

The first release provides foundation/recovery, authentication/session security, companies, locations, access control, catalog and catalog masters, inventory ledger, pricing/promotions/loyalty foundations, tax adapter, registers/shifts, and POS. It must demonstrate one tenant-isolated end-to-end sale with payment and receipt represented by explicit release-safe stubs/contracts because full payments and document design are deferred.

## Data Model Domains

- Platform: Tenant, module manifests, settings, durable state metadata.
- Identity and organization: users, sessions, MFA, login events, companies, legal entities, locations, warehouses, business units, employees, roles, permissions.
- Commerce masters: products/services, categories, brands, units, SKUs, barcodes, price rules, discounts, promotions, loyalty, tax configuration.
- Operations: stock ledger and movements, registers, drawers, shifts, sales and sale lines.
- Deferred domains: CRM, orders, payments, documents, suppliers, procurement, accounting, expenses, workforce, WMS, industry packs, omnichannel, logistics, assets, quality, returns, notifications, workflow, reporting, AI, i18n, SaaS administration, support, integrations, and compliance.

Cross-domain identifiers, tenant ownership, status semantics, money precision, timezone handling, deletion/retention rules, and event contracts must be standardized in foundation/shared contracts.

## Security Model

Use defense in depth: validated inputs, secure authentication, MFA support, revocable/rotating sessions, least privilege, server-derived tenant scope, encrypted transport, secret separation, safe error handling, dependency and static analysis, rate limiting for authentication and sensitive actions, and protection from common web threats. Never log secrets or sensitive payment data. Security-sensitive defaults fail closed.

## Authorization Model

Adopt tenant-scoped role-based access control with explicit named permissions and optional company/location constraints. Every protected API checks authenticated identity, tenant membership, resource scope, and action permission server-side. UI controls reflect permissions but never replace API enforcement. Founder/platform access is deferred and must be separately isolated from tenant roles.

## Audit Model

Material reads where legally/security relevant and all mutations record actor, tenant, action, target, timestamp, outcome, correlation/request identifier, and safe before/after values. Audit records are append-oriented, queryable by authorized users, and protected from ordinary mutation. Retention duration, export, immutability mechanism, and privacy erasure interactions require human policy decisions.

## Integration Strategy

A module manifest is the integration source of truth for routes, permissions, schema fragments, APIs, tests, dependencies, and status. Generators compose central registries and schema to minimize merge conflicts. Shared contracts are versioned and contract-tested. External providers are accessed through adapters with idempotency, retries, timeout/circuit-breaker policy, observability, and secrets supplied only at deployment. Tax, payment, receipt, and later ecommerce integrations must remain replaceable behind interfaces.

## Internationalization

The lifetime product includes languages, currency, locale, and globalization. Release 0.1.0 must be structurally ready: UTF-8, locale-aware display boundaries, ISO currency codes, decimal money (never binary floating point), stored UTC timestamps with location timezone conversion, and translatable UI strings. Multi-language administration and broad locale packs are deferred.

## Deployment Strategy

Begin with a reproducible, local/external-drive development deployment and local Git checkpoints as required by the source. Provide environment templates without secrets, deterministic builds from a lockfile, relational database migrations, health checks, backup/restore documentation, and separate dev/test/production configuration. The production hosting model, database engine, CI platform, remote repository, domains/TLS, observability stack, disaster-recovery targets, and high availability are human decisions.

## Testing Strategy

Each module requires unit, API, tenant-isolation, permission-denial, validation, and smoke tests. Cross-module contracts and generated artifacts require integration tests. Release validation adds database schema/migration checks, typecheck, lint, dependency/security scanning, production build, end-to-end sale, session security, stock ledger integrity, tax/pricing determinism, and backup/restore rehearsal. Critical financial/inventory rules use deterministic fixtures and concurrency/retry tests.

## Release Strategy

Ship a narrow vertical slice as RPOS 0.1.0 after modules 000–011 pass their gates and a human approves the evidence. Deferred manifests may exist only as planning metadata; incomplete features must not appear enabled. Later capabilities are introduced in dependency order behind explicit release decisions. No module or agent approves its own work.

## Lifetime Capabilities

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
- 012 Customer CRM
- 013 Quotes, Sales Orders, Fulfillment & Invoicing
- 014 Payments, Payment Links, Refunds & Reconciliation
- 015 Receipt, Bill, Invoice & Document Designer
- 016 Supplier / Vendor Management
- 017 Procurement, RFQ, Purchase Orders & Goods Receipt
- 018 Accounting & Finance
- 019 Expense & Reimbursement Management
- 020 Employees, Scheduling, Attendance & Time
- 021 Warehouse Management System
- 022 Restaurant Industry Pack
- 023 Grocery / Convenience Store Industry Pack
- 024 Manufacturing / MRP Industry Pack
- 025 Service Business / Work Order Pack
- 026 Omnichannel Order Management
- 027 Ecommerce & Marketplace Integrations
- 028 Delivery, Dispatch & Logistics
- 029 Asset & Maintenance Management
- 030 Quality, Inspection, Recall & Corrective Action
- 031 Returns, Exchanges, RMA & Warranty Claims
- 032 Notifications & Communication Hub
- 033 Workflow, Approvals & Automation
- 034 Reporting, Analytics & BI
- 035 Inbuilt AI Assistant & Business Agents
- 036 Languages, Currency, Locale & Globalization
- 037 Tenant Subscription, Plans & SaaS Billing
- 038 Founder Platform Console
- 039 Helpdesk, Knowledge Base & Guided Onboarding
- 040 Integration Hub, API Keys & Webhooks
- 041 Security, Audit, Data Retention & Compliance Controls
- 042 Final Integration, QA, Build & Release

## Deferred Capabilities

- Customer CRM (module 012)
- Quotes, Sales Orders, Fulfillment & Invoicing (module 013)
- Payments, Payment Links, Refunds & Reconciliation (module 014)
- Receipt, Bill, Invoice & Document Designer (module 015)
- Supplier / Vendor Management (module 016)
- Procurement, RFQ, Purchase Orders & Goods Receipt (module 017)
- Accounting & Finance (module 018)
- Expense & Reimbursement Management (module 019)
- Employees, Scheduling, Attendance & Time (module 020)
- Warehouse Management System (module 021)
- Restaurant Industry Pack (module 022)
- Grocery / Convenience Store Industry Pack (module 023)
- Manufacturing / MRP Industry Pack (module 024)
- Service Business / Work Order Pack (module 025)
- Omnichannel Order Management (module 026)
- Ecommerce & Marketplace Integrations (module 027)
- Delivery, Dispatch & Logistics (module 028)
- Asset & Maintenance Management (module 029)
- Quality, Inspection, Recall & Corrective Action (module 030)
- Returns, Exchanges, RMA & Warranty Claims (module 031)
- Notifications & Communication Hub (module 032)
- Workflow, Approvals & Automation (module 033)
- Reporting, Analytics & BI (module 034)
- Inbuilt AI Assistant & Business Agents (module 035)
- Languages, Currency, Locale & Globalization (module 036)
- Tenant Subscription, Plans & SaaS Billing (module 037)
- Founder Platform Console (module 038)
- Helpdesk, Knowledge Base & Guided Onboarding (module 039)
- Integration Hub, API Keys & Webhooks (module 040)
- Security, Audit, Data Retention & Compliance Controls (module 041)
- Final Integration, QA, Build & Release (module 042)

Full payments, receipt/document design, and customer CRM are especially relevant immediately after 0.1.0; industry packs, advanced operations, platform services, AI, SaaS administration, founder/support consoles, integrations, and formal compliance follow only after their prerequisites and policies are approved.

## Ambiguities, Contradictions, and Assumptions

- The two source files are exact duplicates, not independent specifications; duplicate requirements are consolidated.
- The source calls the system “global” but places full i18n at module 036. Assumption: 0.1.0 is globalization-ready but not fully localized.
- The recommended sale flow names a “payment stub” and “receipt” while full payments and document design are modules 014 and 015. Assumption: POS 0.1.0 uses clearly labeled non-provider payment tender records and a basic non-designer receipt; no real payment processing is claimed.
- The playbook says later modules can recreate missing prerequisites, but this plan prohibits parallel substitute foundations; declared prerequisites must be completed first.
- The source prescribes local checkpoints and includes commands that tolerate commit failure. Release evidence must not treat a failed checkpoint as success.
- Database engine, identity token/session implementation, payment/tax providers, compliance jurisdictions, production topology, accessibility target, supported browser/device matrix, offline behavior, and performance/SLO targets are unspecified and require decisions.
