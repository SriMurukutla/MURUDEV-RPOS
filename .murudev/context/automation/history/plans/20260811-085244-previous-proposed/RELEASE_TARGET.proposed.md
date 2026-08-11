# RPOS Release Target (Proposed)

## Version

RPOS 0.1.0 — Initial Coherent Retail Release (proposal).

## Outcome

A small retail business can create a tenant and company, configure a location and authorized users, set locale/currency/tax, maintain catalog and inventory, configure prices and a register, complete an auditable POS sale with a recorded manual/cash payment, decrement stock atomically, and produce a receipt. Managers can inspect basic sales/inventory reporting and security audit records.

## Included modules

- foundation: Platform Foundation & Recovery System
- identity: Authentication, Login & Session Security
- company: Company & Legal Entity Management
- locations: Stores, Branches, Warehouses & Business Units
- access-control: Users, Employees, Roles & Permissions
- catalog: Product, Goods & Services Master
- catalog-masters: Categories, Brands, UOM, SKU & Barcode
- inventory: Inventory & Stock Ledger
- pricing: Pricing, Discounts, Promotions & Loyalty
- tax: Worldwide Tax Configuration & Calculation Adapter
- register: POS Registers, Cash Drawer & Shifts
- pos: Point of Sale
- customers: Customer CRM
- sales: Quotes, Sales Orders, Fulfillment & Invoicing
- payments: Payments, Payment Links, Refunds & Reconciliation
- documents: Receipt, Bill, Invoice & Document Designer
- notifications: Notifications & Communication Hub
- reporting: Reporting, Analytics & BI
- i18n: Languages, Currency, Locale & Globalization
- security: Security, Audit, Data Retention & Compliance Controls
- release: Final Integration, QA, Build & Release

## Included capability boundary

- Browser-based ERP shell, health checks, manifest integration, state/resume tooling, relational migrations, and installer/test-installer generation.
- Secure login, logout, password recovery, MFA, sessions, tenant membership, RBAC, company/location administration, and audit viewing.
- Goods/services catalog, categories, brands, UOM, SKU/barcode, inventory ledger, adjustment/transfer/count, pricing/discount basics, tax configuration/calculation, register shifts/cash movements, POS checkout/hold/resume, customers, recorded payments/refunds, receipts, notifications, locale/currency settings, and essential reporting.
- Payment capability in 0.1.0 is provider-neutral recording with cash/manual tender; live card acquiring is not a stopping condition without an approved provider and compliance scope.
- English is the shipped base language; the internationalization framework, locale, currency, and translation override capability are included. Additional reviewed translation catalogs are not assumed.

## Deferred

- suppliers: Supplier / Vendor Management
- procurement: Procurement, RFQ, Purchase Orders & Goods Receipt
- accounting: Accounting & Finance
- expenses: Expense & Reimbursement Management
- workforce: Employees, Scheduling, Attendance & Time
- wms: Warehouse Management System
- restaurant: Restaurant Industry Pack
- grocery: Grocery / Convenience Store Industry Pack
- manufacturing: Manufacturing / MRP Industry Pack
- services: Service Business / Work Order Pack
- oms: Omnichannel Order Management
- ecommerce: Ecommerce & Marketplace Integrations
- logistics: Delivery, Dispatch & Logistics
- assets: Asset & Maintenance Management
- quality: Quality, Inspection, Recall & Corrective Action
- returns: Returns, Exchanges, RMA & Warranty Claims
- workflow: Workflow, Approvals & Automation
- ai: Inbuilt AI Assistant & Business Agents
- saas-admin: Tenant Subscription, Plans & SaaS Billing
- support: Helpdesk, Knowledge Base & Guided Onboarding
- integrations: Integration Hub, API Keys & Webhooks
- founder-console: Founder Platform Console

Live payment-provider certification, country-specific fiscal certification, offline POS, native mobile apps, production hosting topology, and named third-party integrations are also deferred until approved because the source does not define them.

## Dependencies and order

Modules follow `MODULE_INDEX.proposed.json`. Foundation precedes identity and organization; catalog masters and locations precede inventory; inventory/pricing/tax/register precede POS; security, reporting, and release verification consume the completed core. External deployment needs approved environment, secrets, database, email/SMS, tax, and payment choices; these are not required to produce a local testable build.

## Release stopping condition

Stop autonomous development for 0.1.0 only when every included module is complete, every objective criterion in `ACCEPTANCE_CRITERIA.proposed.yaml` passes in a clean environment, the generated test installer succeeds, the end-to-end retail transaction succeeds, no open blocker/critical defect remains, deferred modules have not been silently pulled into scope, and a human has reviewed but not necessarily approved production deployment. This is the release stopping condition, not permanent product completion.
