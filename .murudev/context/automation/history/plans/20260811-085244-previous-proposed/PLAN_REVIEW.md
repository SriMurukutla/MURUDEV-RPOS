# RPOS Plan Review

## 1. Source documents processed

- `input/RPOS_MASTER_DEVELOPMENT_PLAYBOOK.md` — 6,122 lines, version 1.0, SHA-256 `ac5a050ea375dccee0cf849640630eba6e27a2b28c1febc7d4789260c249cf79`. Every file under `input/` was processed; this was the only supplied file.

## 2. Proposed architecture summary

A modular TypeScript monorepo with Next.js web, NestJS API, shared contracts, relational storage composed from Prisma module fragments, module manifests, generated registries/navigation/schema, local Git checkpoints, and disk-based project state/resume files. Security is server-derived multi-tenant scoping plus RBAC and audit. This describes the source proposal and remains subject to architecture approval.

## 3. Total development modules

43 modules, sequences 0–42.

## 4. Proposed initial release version

0.1.0 — Initial Coherent Retail Release.

## 5. Modules included in the initial release

1. foundation
2. identity
3. company
4. locations
5. access-control
6. catalog
7. catalog-masters
8. inventory
9. pricing
10. tax
11. register
12. pos
13. customers
14. sales
15. payments
16. documents
17. notifications
18. reporting
19. i18n
20. security
21. release

## 6. Modules deferred to future releases

1. suppliers
2. procurement
3. accounting
4. expenses
5. workforce
6. wms
7. restaurant
8. grocery
9. manufacturing
10. services
11. oms
12. ecommerce
13. logistics
14. assets
15. quality
16. returns
17. workflow
18. ai
19. saas-admin
20. support
21. integrations
22. founder-console

## 7. Source ambiguities

- The source names frameworks but not exact versions, deployment topology, supported browsers/devices, accessibility standard, database engine, availability/recovery targets, data-residency regions, or observability stack.
- “Worldwide” does not enumerate launch countries, fiscal-device/e-invoice rules, privacy regimes, tax providers, translations, or currencies.
- Payment providers, tender types, PCI boundary, offline behavior, receipt hardware, barcode/scanner protocols, and test-installer format are unspecified.
- Module page labels are capabilities rather than complete route/field/contract definitions. Reporting reads “all completed modules,” so report contracts must evolve explicitly.

## 8. Source contradictions

- The numeric roadmap places `security` after `founder-console`, while founder console declares security as a dependency. The deterministic plan resolves this by topologically resequencing the jobs so security precedes founder console.
- The source says numeric order is recommended but also says later modules may create missing minimum prerequisites. Deterministic execution forbids implicit prerequisite creation; prerequisites must be completed as their own jobs.
- The source’s first-session list mentions inventory “after catalog masters as needed,” while inventory’s declared dependencies omit catalog masters. This plan makes catalog masters an explicit inventory prerequisite.
- POS lists returns/exchanges even though a fuller returns module exists later. Initial POS supports transaction-linked basic POS return/refund; RMA, vendor return, exchange orchestration, and warranty claims remain in the future returns module.
- Payments depends on both sales and POS in the source, but an initial coherent POS sale needs payment. The initial boundary allows provider-neutral cash/manual payment recording in the payments module; full sales-order dependency is satisfied before the future full payments expansion or must be contract-decoupled with human approval.

## 9. Assumptions made only for organization/architecture

- 0.1.0 targets a usable browser-based small-retail workflow, while preserving the lifetime POS+ERP roadmap.
- English is the base catalog and i18n infrastructure ships; translated content is not invented.
- Cash/manual tender is sufficient for the local testable release; no live processor is assumed.
- Queue ownership patterns normalize the inconsistent singular/plural sample paths into one slug-based convention.
- Release verification is a development module because it owns repeatable system checks and release evidence, not because it signifies lifetime completion.

## 10. Decisions requiring human approval

- Approve 0.1.0 scope and whether sales, suppliers/procurement, or live card payments must move into it.
- Approve framework/runtime/database versions, hosting topology, tenancy storage model, identity provider, secret manager, observability, backup/RPO/RTO, supported device/browser matrix, and accessibility target.
- Select launch countries, tax/fiscal/e-invoice obligations, payment providers and PCI scope, languages, privacy/retention regimes, and production SLAs.
- Approve offline POS requirements, installer packaging/signing/distribution, licensing, pricing/entitlements, AI provider/data policy, and source ownership conventions.

## 11. Recommended first module

000 — foundation.

## 12. Recommended module sequence

Use the topologically valid sequences 000–042 in `MODULE_INDEX.proposed.json`; execute a job only when every declared prerequisite is complete. For 0.1.0, execute included modules in dependency order and then release; deferred jobs remain future scope.

## 13. Explicit autonomous-development stopping condition

Autonomous development must stop when the 0.1.0 acceptance suite passes for one immutable commit and a local test installer/build is produced, or earlier if a required human decision, credential/provider choice, production operation, shared-contract ownership change, security ambiguity, or destructive action is encountered. It must not deploy, approve the plan, alter autonomy controls, create production credentials, or continue into deferred modules.

## 14. Major technical risks

- Prisma fragment composition can fail on cross-fragment relations or duplicate model ownership; generated API module composition needs a stable typed contract.
- POS/payment/inventory atomicity, retries, concurrency, money rounding, tax accuracy, and time-zone boundaries are high-risk.
- Broad module count creates schema/event/API evolution and regression risk. Reporting and AI may couple to unstable domain models.
- One external disk is a single point of failure; local Git alone is not an independent backup. Hardware/offline requirements remain unknown.

## 15. Security risks

- Cross-tenant data leakage through missing filters, identifiers, exports, caches, jobs, files, logs, reports, or webhooks.
- Broken object authorization, privilege escalation, unsafe support access, session/token theft, secret leakage, webhook forgery, injection, and audit tampering.
- Payment, employee, customer, and AI conversation data may trigger regulatory obligations not defined by the source. AI actions require permission confinement and approval.

## 16. Release risks

- “Worldwide” expectations may be mistaken for certified country readiness. 0.1.0 is not certified for any unspecified jurisdiction or payment scheme.
- Live acquiring, offline operation, printer/scanner integration, deployment, translations, and operational support may be expected but are not approved stopping conditions.
- Acceptance depends on later repository scripts and test infrastructure being objectively implemented. Scope creep into full ERP would prevent a coherent first release.
