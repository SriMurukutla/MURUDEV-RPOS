# RPOS Release Target (Proposed)

Status: Proposed for human review; not approved.

## Proposed Initial Version

RPOS 0.1.0.

## Exact Release Objective

Deliver a secure, tenant-isolated, buildable ERP/POS vertical slice in which an authorized user can authenticate, select an allowed company/location, open a register shift, find or scan a catalog item, apply deterministic price and tax rules, record a sale using a non-provider tender stub, decrement stock exactly once, produce a basic receipt representation, close/reconcile the shift at a basic level, and recover project context from manifests, generated state, tests, and a local checkpoint.

## Included Capabilities

- 000 — Platform Foundation & Recovery System
- 001 — Authentication, Login & Session Security
- 002 — Company & Legal Entity Management
- 003 — Stores, Branches, Warehouses & Business Units
- 004 — Users, Employees, Roles & Permissions
- 005 — Product, Goods & Services Master
- 006 — Categories, Brands, UOM, SKU & Barcode
- 007 — Inventory & Stock Ledger
- 008 — Pricing, Discounts, Promotions & Loyalty
- 009 — Worldwide Tax Configuration & Calculation Adapter
- 010 — POS Registers, Cash Drawer & Shifts
- 011 — Point of Sale

Also included are shared foundations needed by those modules: tenant isolation, permission enforcement, audit events for material mutations, deterministic integration generation, basic accessibility/error states, security checks, test fixtures, health checks, migration validation, and recovery documentation.

## Excluded and Deferred Capabilities

- 012 — Customer CRM
- 013 — Quotes, Sales Orders, Fulfillment & Invoicing
- 014 — Payments, Payment Links, Refunds & Reconciliation
- 015 — Receipt, Bill, Invoice & Document Designer
- 016 — Supplier / Vendor Management
- 017 — Procurement, RFQ, Purchase Orders & Goods Receipt
- 018 — Accounting & Finance
- 019 — Expense & Reimbursement Management
- 020 — Employees, Scheduling, Attendance & Time
- 021 — Warehouse Management System
- 022 — Restaurant Industry Pack
- 023 — Grocery / Convenience Store Industry Pack
- 024 — Manufacturing / MRP Industry Pack
- 025 — Service Business / Work Order Pack
- 026 — Omnichannel Order Management
- 027 — Ecommerce & Marketplace Integrations
- 028 — Delivery, Dispatch & Logistics
- 029 — Asset & Maintenance Management
- 030 — Quality, Inspection, Recall & Corrective Action
- 031 — Returns, Exchanges, RMA & Warranty Claims
- 032 — Notifications & Communication Hub
- 033 — Workflow, Approvals & Automation
- 034 — Reporting, Analytics & BI
- 035 — Inbuilt AI Assistant & Business Agents
- 036 — Languages, Currency, Locale & Globalization
- 037 — Tenant Subscription, Plans & SaaS Billing
- 038 — Founder Platform Console
- 039 — Helpdesk, Knowledge Base & Guided Onboarding
- 040 — Integration Hub, API Keys & Webhooks
- 041 — Security, Audit, Data Retention & Compliance Controls
- 042 — Final Integration, QA, Build & Release

No live payment-provider processing, charge/refund, fiscal certification, configurable document designer, full CRM, production SaaS billing, founder console, AI, or claim of jurisdictional compliance is included.

## Release Stopping Condition

Stop scope expansion when modules 000–011 are complete and integrated, all machine-readable acceptance criteria pass with retained evidence, the end-to-end sale succeeds without cross-tenant access or duplicate stock decrement under retry, deferred routes are disabled, no unresolved critical/high release-blocking security defect remains, recovery artifacts are regenerated, and an independent human reviewer records approval. Any failure keeps the release unready; do not pull deferred modules into 0.1.0 except by an approved scope change.

## Release Validation Requirements

- Clean reproducible install/build using repository-declared commands and lockfile in an isolated test environment.
- Schema composition and migrations validate from an empty database and an approved upgrade fixture; rollback/restore procedure is documented and rehearsed safely.
- Typecheck, lint, unit, API, integration, end-to-end, tenant-isolation, authorization-denial, and smoke suites pass.
- Authentication session security, MFA path, logout/revocation, rate limits, and safe error behavior are verified.
- End-to-end sale validates price/tax determinism, register state, auditable sale, idempotent tender stub, exactly-once stock ledger effect, and basic receipt output.
- Accessibility baseline, supported browser/device smoke matrix, documentation, environment templates, health checks, logging, backup/restore, and release notes are reviewed.
- Human decisions listed in PLAN_REVIEW.md are resolved or explicitly accepted as release constraints.
