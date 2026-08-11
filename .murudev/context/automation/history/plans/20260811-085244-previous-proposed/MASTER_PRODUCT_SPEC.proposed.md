# RPOS Master Product Specification (Proposed)

## Status and authority

This document consolidates the lifetime vision in `RPOS_MASTER_DEVELOPMENT_PLAYBOOK.md` (version 1.0). It is a proposed specification requiring human approval. It preserves the source capabilities; it does not make every capability an initial-release requirement.

## Product vision

RPOS is a worldwide, multi-tenant, modular POS + ERP platform for very small businesses that can scale toward larger organizations. It supports retail, grocery, food service, service businesses, and manufacturing through a common core and optional industry packs. The lifetime platform is multilingual, multi-currency, multi-country, AI-enabled, and extensible.

## Architectural principles

- TypeScript web and API applications, with the source proposing Next.js and NestJS, and a relational schema composed from module-owned Prisma fragments.
- Every domain module owns its UI routes, API implementation, schema fragment, tests, documentation, and machine-readable manifest. Generated registries compose modules; generated files are not manually maintained.
- Disk state, Git history, manifests, current-state documentation, and a resume prompt—not chat history—provide continuity.
- Tenant context is authenticated and derived by the server. Every tenant-owned lookup and mutation is tenant-scoped. Company and location scope refine tenant scope where applicable.
- Authorization uses explicit permissions and least privilege. Sensitive changes are auditable. Operational writes are idempotent; critical records use concurrency controls.
- List, create, detail, edit, dashboard, board, designer, and settings pages follow the universal page standards in the source.
- Installed modules may be disabled by entitlements or feature flags. Stable contracts and events connect modules.

## Cross-cutting product requirements

### Global operation

Locale, language, currency, exchange rates, regional formats, time zones, country configuration, and worldwide tax adapters are first-class. Money uses fixed-precision storage and explicit currency. Time is stored unambiguously and rendered in the authorized business time zone. The source does not define tax-provider or country certification commitments; those require approval.

### Multi-tenancy and security

Tenant isolation applies to database queries, APIs, exports, caches, jobs, files, reports, logs, and integrations. Authentication includes password recovery, MFA, refresh/logout, session management, and login events. RBAC includes users, invitations, roles, permissions, and approval limits. The lifetime security layer adds audit log, security events, device trust, retention, backup status, and access review. Platform support access is explicit, time-bound, approved, and audited.

### Data and audit

Domain records use identifiers, tenant keys where owned by a tenant, timestamps, relational integrity, indexes, uniqueness rules, and safe statuses. Financial, inventory, payment, register, workflow, and other critical operations retain durable server-side truth. Mutations record actor, tenant, action, target, time, request correlation, and relevant before/after values without logging secrets.

### UX and accessibility

The ERP shell provides modular navigation. Pages expose loading, empty, success, validation, permission-denied, and failure states. Lists support search/filter/pagination. Server rules remain authoritative. POS and operational boards optimize fast workflows while retaining durable server state. Accessibility and responsive-browser targets need measurable human approval because the source does not name standards or device matrices.

### Integration and extensibility

The platform supports API keys, webhooks, integration logs, ecommerce/marketplace synchronization, and modular industry packs. Webhook delivery is signed, retried, observable, and idempotent. External credentials are secret-managed and never stored in source.

### AI

The AI assistant provides conversations, insights, and proposed business actions. AI permissions never exceed the initiating user and tenant. Material actions require explicit approval, are auditable, and must not execute arbitrary tenant code. Provider, model, retention, and regional-processing choices remain approval decisions.

## Lifetime capability map

### 00 — Platform Foundation & Recovery System

Purpose: Deliver platform foundation & recovery system as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Bootstrap / health page; Global ERP shell; Module navigation shell; /api/health; /api/system-info.

Core records: Tenant, ModuleManifest, SystemSetting. Dependencies: none. Planned scope: initial release.

### 01 — Authentication, Login & Session Security

Purpose: Deliver authentication, login & session security as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Login; Forgot password; MFA verification; My sessions; Access denied; /api/auth/login; /api/auth/logout; /api/auth/refresh; /api/auth/mfa; /api/auth/sessions.

Core records: User, Session, MfaMethod, LoginEvent. Dependencies: foundation. Planned scope: initial release.

### 02 — Company & Legal Entity Management

Purpose: Deliver company & legal entity management as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Company list; Create company; Company details; Edit company; Legal entities; Company settings; /api/companies; /api/companies/:id; /api/legal-entities.

Core records: Company, LegalEntity, BusinessRegistration. Dependencies: foundation, identity. Planned scope: initial release.

### 03 — Stores, Branches, Warehouses & Business Units

Purpose: Deliver stores, branches, warehouses & business units as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Location list; Create location; Location details; Warehouses; Departments / cost centers; Store hours; /api/locations; /api/warehouses; /api/departments; /api/cost-centers.

Core records: Location, Warehouse, Department, CostCenter, BusinessUnit. Dependencies: company. Planned scope: initial release.

### 04 — Users, Employees, Roles & Permissions

Purpose: Deliver users, employees, roles & permissions as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Users; Invite user; User details; Roles; Permission matrix; Approval limits; /api/users; /api/roles; /api/permissions; /api/invitations.

Core records: Role, Permission, RolePermission, UserRole, ApprovalLimit. Dependencies: identity, company. Planned scope: initial release.

### 05 — Product, Goods & Services Master

Purpose: Deliver product, goods & services master as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Item list; Create item; Item details; Edit item; Variants; Images / documents; /api/items; /api/items/:id; /api/variants.

Core records: Item, ItemVariant, ItemImage, ItemAttribute. Dependencies: company. Planned scope: initial release.

### 06 — Categories, Brands, UOM, SKU & Barcode

Purpose: Deliver categories, brands, uom, sku & barcode as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Categories; Brands; Units of measure; Barcode generator; Label queue; /api/categories; /api/brands; /api/uom; /api/barcodes.

Core records: Category, Brand, UnitOfMeasure, Barcode, LabelTemplate. Dependencies: catalog. Planned scope: initial release.

### 07 — Inventory & Stock Ledger

Purpose: Deliver inventory & stock ledger as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Inventory dashboard; Stock by location; Inventory adjustment; Transfer stock; Cycle count; Lots / serials; Expiry; /api/inventory; /api/inventory/adjustments; /api/inventory/transfers; /api/inventory/counts.

Core records: InventoryBalance, InventoryTransaction, StockTransfer, StockCount, Lot, SerialNumber. Dependencies: catalog, catalog-masters, locations. Planned scope: initial release.

### 08 — Pricing, Discounts, Promotions & Loyalty

Purpose: Deliver pricing, discounts, promotions & loyalty as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Price lists; Item prices; Discount rules; Promotions; Coupons; Loyalty program; /api/pricing; /api/promotions; /api/coupons; /api/loyalty.

Core records: PriceList, ItemPrice, DiscountRule, Promotion, Coupon, LoyaltyAccount. Dependencies: catalog, catalog-masters. Planned scope: initial release.

### 09 — Worldwide Tax Configuration & Calculation Adapter

Purpose: Deliver worldwide tax configuration & calculation adapter as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Tax jurisdictions; Tax rates; Tax categories; Exemptions; Tax calculation simulator; /api/tax/config; /api/tax/calculate; /api/tax/exemptions.

Core records: TaxJurisdiction, TaxRate, TaxCategory, TaxExemption, TaxCalculation. Dependencies: company, locations, catalog. Planned scope: initial release.

### 10 — POS Registers, Cash Drawer & Shifts

Purpose: Deliver pos registers, cash drawer & shifts as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Registers; Open shift; Active shift; Cash movement; Close shift; X/Z reports; /api/registers; /api/shifts; /api/cash-movements; /api/register-reports.

Core records: Register, RegisterShift, CashMovement, DrawerCount. Dependencies: locations, access-control. Planned scope: initial release.

### 11 — Point of Sale

Purpose: Deliver point of sale as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: POS sell screen; Item search; Cart / checkout; Hold / resume sale; Return / exchange; Receipt result; /api/pos/checkout; /api/pos/hold; /api/pos/resume; /api/pos/returns.

Core records: PosTransaction, PosLine, HeldCart. Dependencies: catalog, inventory, pricing, tax, register. Planned scope: initial release.

### 12 — Customer CRM

Purpose: Deliver customer crm as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Customer list; Create customer; Customer 360; Addresses; Customer balance; Purchase history; /api/customers; /api/customers/:id/history; /api/customers/:id/balance.

Core records: Customer, CustomerAddress, CustomerNote, CustomerPreference. Dependencies: company. Planned scope: initial release.

### 13 — Quotes, Sales Orders, Fulfillment & Invoicing

Purpose: Deliver quotes, sales orders, fulfillment & invoicing as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Quotes; Create quote; Sales orders; Order details; Fulfillment; Invoices; Credit notes; /api/quotes; /api/sales-orders; /api/fulfillments; /api/invoices.

Core records: Quote, SalesOrder, SalesOrderLine, Fulfillment, Invoice, CreditNote. Dependencies: customers, catalog, inventory, pricing, tax. Planned scope: initial release.

### 14 — Payments, Payment Links, Refunds & Reconciliation

Purpose: Deliver payments, payment links, refunds & reconciliation as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Payments; Payment details; Create payment link; Refunds; Reconciliation; Payment provider settings; /api/payments; /api/payment-links; /api/refunds; /api/payment-reconciliation.

Core records: Payment, PaymentAttempt, PaymentLink, Refund, PaymentReconciliation. Dependencies: sales, pos. Planned scope: initial release.

### 15 — Receipt, Bill, Invoice & Document Designer

Purpose: Deliver receipt, bill, invoice & document designer as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Template list; Template editor; Receipt preview; Invoice preview; Print queue; Email / PDF delivery; /api/document-templates; /api/documents/render; /api/print-jobs.

Core records: DocumentTemplate, DocumentField, GeneratedDocument, PrintJob. Dependencies: sales, pos. Planned scope: initial release.

### 16 — Supplier / Vendor Management

Purpose: Deliver supplier / vendor management as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Supplier list; Create supplier; Supplier 360; Supplier items; Contracts; Performance; /api/suppliers; /api/supplier-items; /api/supplier-performance.

Core records: Supplier, SupplierAddress, SupplierItem, SupplierContract, SupplierScore. Dependencies: company, catalog. Planned scope: future release.

### 17 — Procurement, RFQ, Purchase Orders & Goods Receipt

Purpose: Deliver procurement, rfq, purchase orders & goods receipt as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Purchase requests; RFQs; Quote comparison; Purchase orders; PO details; Goods receipt; Three-way match; /api/purchase-requests; /api/rfqs; /api/purchase-orders; /api/goods-receipts; /api/three-way-match.

Core records: PurchaseRequest, RFQ, SupplierQuote, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, MatchResult. Dependencies: suppliers, inventory. Planned scope: future release.

### 18 — Accounting & Finance

Purpose: Deliver accounting & finance as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Finance dashboard; Chart of accounts; Journal entries; Accounts receivable; Accounts payable; Bank reconciliation; Financial statements; /api/accounts; /api/journals; /api/ledger; /api/bank-reconciliation; /api/financial-reports.

Core records: Account, Journal, JournalEntry, LedgerEntry, BankAccount, BankTransaction, FiscalPeriod. Dependencies: sales, procurement, payments. Planned scope: future release.

### 19 — Expense & Reimbursement Management

Purpose: Deliver expense & reimbursement management as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Expenses; New expense; Receipt capture; Reimbursements; Expense approvals; Expense reports; /api/expenses; /api/reimbursements; /api/expense-approvals.

Core records: Expense, ExpenseReceipt, ExpenseCategory, Reimbursement. Dependencies: accounting, access-control. Planned scope: future release.

### 20 — Employees, Scheduling, Attendance & Time

Purpose: Deliver employees, scheduling, attendance & time as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Employees; Employee details; Schedule board; Clock in/out; Timesheets; Leave; Attendance; /api/employees; /api/schedules; /api/time-entries; /api/leave.

Core records: Employee, Shift, TimeEntry, LeaveRequest, AttendanceEvent. Dependencies: access-control, locations. Planned scope: future release.

### 21 — Warehouse Management System

Purpose: Deliver warehouse management system as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Receiving; Put-away; Bin map; Pick list; Packing; Shipping; Warehouse tasks; /api/wms/receive; /api/wms/putaway; /api/wms/pick; /api/wms/pack; /api/shipments.

Core records: Bin, WarehouseTask, PickWave, PackJob, Shipment. Dependencies: inventory, locations, procurement, sales. Planned scope: future release.

### 22 — Restaurant Industry Pack

Purpose: Deliver restaurant industry pack as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Table map; Kitchen display; Menu modifiers; Recipe / ingredients; Dine-in order; Takeout / delivery; Reservations; /api/restaurant/tables; /api/kitchen/tickets; /api/recipes; /api/reservations.

Core records: DiningTable, KitchenTicket, MenuModifier, Recipe, Reservation. Dependencies: pos, catalog, inventory. Planned scope: future release.

### 23 — Grocery / Convenience Store Industry Pack

Purpose: Deliver grocery / convenience store industry pack as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: PLU setup; Weighted items; Age verification rules; Expiry watch; Shelf label batch; Vendor replenishment; /api/grocery/plu; /api/grocery/age-rules; /api/grocery/replenishment.

Core records: Plu, WeightedBarcodeRule, AgeRestriction, ShelfLabelBatch. Dependencies: pos, inventory, catalog-masters. Planned scope: future release.

### 24 — Manufacturing / MRP Industry Pack

Purpose: Deliver manufacturing / mrp industry pack as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: BOMs; Work centers; Routings; Production orders; Material planning; Production reporting; Scrap / rework; /api/mrp/boms; /api/mrp/work-centers; /api/mrp/production-orders; /api/mrp/plan.

Core records: BillOfMaterial, BomLine, WorkCenter, Routing, ProductionOrder, MaterialRequirement, ProductionEvent. Dependencies: inventory, catalog, procurement. Planned scope: future release.

### 25 — Service Business / Work Order Pack

Purpose: Deliver service business / work order pack as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Appointments; Work orders; Technician board; Estimate; Service history; Customer signature; /api/appointments; /api/work-orders; /api/technician-board.

Core records: Appointment, WorkOrder, WorkOrderLine, TechnicianAssignment, ServiceSignature. Dependencies: customers, sales, workforce. Planned scope: future release.

### 26 — Omnichannel Order Management

Purpose: Deliver omnichannel order management as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Order inbox; Channel orders; Routing rules; Backorders; Store pickup; Order exceptions; /api/oms/orders; /api/oms/routing; /api/oms/exceptions.

Core records: Channel, ChannelOrder, OrderRoutingRule, OrderException. Dependencies: sales, locations. Planned scope: future release.

### 27 — Ecommerce & Marketplace Integrations

Purpose: Deliver ecommerce & marketplace integrations as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Channels; Connect store; Product sync; Inventory sync; Order sync; Integration logs; /api/commerce/connections; /api/commerce/sync; /api/commerce/logs.

Core records: CommerceConnection, SyncJob, ExternalProductMap, ExternalOrderMap. Dependencies: oms, catalog, inventory. Planned scope: future release.

### 28 — Delivery, Dispatch & Logistics

Purpose: Deliver delivery, dispatch & logistics as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Deliveries; Dispatch board; Drivers; Routes; Delivery details; Proof of delivery; /api/deliveries; /api/dispatch; /api/routes; /api/proof-of-delivery.

Core records: Delivery, Driver, Route, RouteStop, ProofOfDelivery. Dependencies: sales, workforce. Planned scope: future release.

### 29 — Asset & Maintenance Management

Purpose: Deliver asset & maintenance management as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Assets; Asset details; Maintenance schedule; Maintenance work order; Warranty; Depreciation link; /api/assets; /api/maintenance-plans; /api/maintenance-work-orders.

Core records: Asset, MaintenancePlan, MaintenanceWorkOrder, Warranty. Dependencies: accounting, workforce. Planned scope: future release.

### 30 — Quality, Inspection, Recall & Corrective Action

Purpose: Deliver quality, inspection, recall & corrective action as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Inspections; Inspection template; Failed inspections; Corrective actions; Lot holds; Recall management; /api/quality/inspections; /api/quality/corrective-actions; /api/quality/recalls.

Core records: Inspection, InspectionResult, CorrectiveAction, InventoryHold, Recall. Dependencies: inventory, suppliers, manufacturing. Planned scope: future release.

### 31 — Returns, Exchanges, RMA & Warranty Claims

Purpose: Deliver returns, exchanges, rma & warranty claims as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Returns; Create return; RMA details; Exchange; Vendor return; Warranty claim; /api/returns; /api/rma; /api/vendor-returns; /api/warranty-claims.

Core records: Return, ReturnLine, Rma, VendorReturn, WarrantyClaim. Dependencies: sales, inventory, suppliers, payments. Planned scope: future release.

### 32 — Notifications & Communication Hub

Purpose: Deliver notifications & communication hub as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Notification center; Templates; Rules; Delivery history; User preferences; /api/notifications; /api/notification-rules; /api/notification-preferences.

Core records: Notification, NotificationTemplate, NotificationRule, DeliveryAttempt. Dependencies: identity. Planned scope: initial release.

### 33 — Workflow, Approvals & Automation

Purpose: Deliver workflow, approvals & automation as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Workflow list; Workflow builder; Approval inbox; Automation history; Rule tester; /api/workflows; /api/workflow-runs; /api/approvals.

Core records: Workflow, WorkflowStep, WorkflowRun, ApprovalRequest, ApprovalDecision. Dependencies: access-control, notifications. Planned scope: future release.

### 34 — Reporting, Analytics & BI

Purpose: Deliver reporting, analytics & bi as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Executive dashboard; Sales reports; Inventory reports; Financial reports; Custom report builder; Export center; /api/reports; /api/dashboards; /api/exports.

Core records: ReportDefinition, Dashboard, DashboardWidget, ReportRun. Dependencies: foundation. Planned scope: initial release.

### 35 — Inbuilt AI Assistant & Business Agents

Purpose: Deliver inbuilt ai assistant & business agents as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: AI assistant; AI action approval; AI insights; AI history; AI settings; /api/ai/chat; /api/ai/actions; /api/ai/insights.

Core records: AiConversation, AiMessage, AiAction, AiApproval, AiInsight. Dependencies: workflow, reporting, access-control. Planned scope: future release.

### 36 — Languages, Currency, Locale & Globalization

Purpose: Deliver languages, currency, locale & globalization as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Language settings; Currency settings; Locale settings; Translation overrides; Regional formats; /api/locales; /api/currencies; /api/exchange-rates.

Core records: Locale, Currency, ExchangeRate, TranslationOverride. Dependencies: company. Planned scope: initial release.

### 37 — Tenant Subscription, Plans & SaaS Billing

Purpose: Deliver tenant subscription, plans & saas billing as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Subscription; Plans; Usage; Invoices; Module entitlements; Tenant settings; /api/saas/plans; /api/saas/subscriptions; /api/saas/usage.

Core records: SubscriptionPlan, TenantSubscription, UsageRecord, ModuleEntitlement. Dependencies: foundation, payments. Planned scope: future release.

### 38 — Helpdesk, Knowledge Base & Guided Onboarding

Purpose: Deliver helpdesk, knowledge base & guided onboarding as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Support tickets; Ticket details; Knowledge base; Onboarding checklist; Diagnostic bundle; /api/support/tickets; /api/knowledge; /api/onboarding.

Core records: SupportTicket, SupportMessage, KnowledgeArticle, OnboardingTask. Dependencies: identity, notifications. Planned scope: future release.

### 39 — Integration Hub, API Keys & Webhooks

Purpose: Deliver integration hub, api keys & webhooks as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Integrations; API keys; Webhook endpoints; Webhook history; Integration logs; /api/integrations; /api/api-keys; /api/webhooks.

Core records: Integration, ApiKey, WebhookEndpoint, WebhookDelivery, IntegrationLog. Dependencies: identity, company. Planned scope: future release.

### 40 — Security, Audit, Data Retention & Compliance Controls

Purpose: Deliver security, audit, data retention & compliance controls as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Audit log; Security events; Device sessions; Data retention; Backup status; Access review; /api/audit; /api/security/events; /api/security/devices; /api/security/access-review.

Core records: AuditLog, SecurityEvent, DeviceTrust, RetentionPolicy, AccessReview. Dependencies: identity, access-control. Planned scope: initial release.

### 41 — Founder Platform Console

Purpose: Deliver founder platform console as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: Tenant directory; Tenant health; Feature flags; Module control; Platform usage; Security events; Support access approvals; /api/platform/tenants; /api/platform/features; /api/platform/health; /api/platform/support-access.

Core records: FeatureFlag, TenantHealthSnapshot, SupportAccessGrant, PlatformEvent. Dependencies: saas-admin, security. Planned scope: future release.

### 42 — Final Integration, QA, Build & Release

Purpose: Deliver final integration, qa, build & release as an independently verifiable, tenant-scoped RPOS capability.

Capabilities: System health; Module verification; Release checklist; Migration status; Deployment status; /api/system/modules; /api/system/release; /api/system/migrations.

Core records: ReleaseRecord, MigrationRecord, BuildRecord. Dependencies: foundation, identity, company, locations, access-control, catalog, catalog-masters, inventory, pricing, tax, register, pos, customers, sales, payments, documents, suppliers, procurement, accounting, expenses, workforce, wms, restaurant, grocery, manufacturing, services, oms, ecommerce, logistics, assets, quality, returns, notifications, workflow, reporting, ai, i18n, saas-admin, founder-console, support, integrations, security. Planned scope: initial release.

## Quality and lifecycle

A module is complete only when its manifest is accurate, pages and APIs are functional, schema composition validates, tenant/permission denial tests pass, lint/typecheck/tests/build pass, and durable state is regenerated. A release is a separately gated integration outcome and does not end the lifetime roadmap. Backups must not rely on one physical disk; production deployment, availability, recovery objectives, privacy regimes, payment certification, tax certification, and support SLAs require approved operational specifications.
