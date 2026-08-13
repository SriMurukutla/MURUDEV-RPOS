# RPOS 0.1.0

RPOS is a tenant-isolated retail operations and point-of-sale vertical slice. It includes foundation, secure sessions, organization/location scope, RBAC, catalog masters, inventory ledger, managed tax-profile selection with integer calculations, registers/shifts, idempotent POS checkout, customer profiles, an atomic supplier-to-goods-receipt replenishment workflow, and balanced operational journal postings.

## Run locally

Requirements: Node.js 22+ and npm 10+.

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:3000 and sign in with `admin@rpos.local` / `RposDemo!2026`. Local data is created at `data/rpos.db`. Set a strong `SESSION_SECRET` for any shared deployment; never commit `.env`.

For local evaluation, `RPOS_SEED_INDUSTRY_DEMOS=1` provisions ten tenant-isolated businesses with 100 industry-specific catalog and inventory records each. Every account below uses the local-only password `RposDemo!2026`:

| Login | Industry | Currency |
| --- | --- | --- |
| `cafe@rpos.local` | Cafe & Bakery | USD |
| `grocery@rpos.local` | Grocery | CAD |
| `fashion@rpos.local` | Fashion Retail | GBP |
| `pharmacy@rpos.local` | Pharmacy | EUR |
| `electronics@rpos.local` | Electronics | JPY |
| `restaurant@rpos.local` | Restaurant | INR |
| `hardware@rpos.local` | Hardware | AUD |
| `beauty@rpos.local` | Beauty & Salon | AED |
| `books@rpos.local` | Bookstore | SGD |
| `fitness@rpos.local` | Fitness | BRL |

The flag is opt-in and additive, so production databases never receive demo tenants unless explicitly configured.

If you open the development preview through a different loopback or LAN
hostname, add that hostname to the comma-separated `RPOS_DEV_ORIGINS` value and
restart the server. Do not add public wildcard domains.

## Verify

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

Or run all checks with `npm run check`. Production preview: `npm run build && npm start`.

The browser suite uses `PLAYWRIGHT_EXECUTABLE_PATH` when set, automatically uses
a common system Chrome/Edge/Chromium installation on macOS, and otherwise uses
Playwright's bundled Chromium.

## Architecture and limits

Next.js supplies the accessible responsive UI and route handlers. SQLite/libSQL is the local relational store. Every business query uses tenant scope derived from an HTTP-only revocable session. Money uses integer minor units. Checkout uses a tenant-unique idempotency key, an atomic transaction, unique stock-ledger constraints, and append-oriented audit events.

Database startup applies ordered, transactional migrations recorded in `schema_migrations`. Both clean installs and legacy unversioned databases are covered by migration tests; back up the database before deploying a new application version.

RPOS 0.1.0 records cash, split, and externally approved terminal tenders and renders a basic receipt. Configured terminal/gateway attribution is retained for receipts and reconciliation, while provider authorization stays adapter-owned. It does not collect card data, process funds by itself, provide fiscal certification, or offer offline operation. The demo credentials are seed data, not a secret or production account. Independent human review remains required before release.

The practical operations build also includes a location-scoped return desk. Staff can select an original receipt, perform partial or full item returns against the original tender, restore inventory, and create balanced revenue/tax/refund reversals in one idempotent transaction. Card refunds record only a safe external gateway reference; providers remain adapter-owned.

The order-request inbox captures email, WhatsApp, Telegram, phone, or in-person requests with an external source reference, links a CRM customer, and moves the request through review, acceptance, or decline. Administrators can issue revocable, location-scoped adapter credentials in Settings; email, WhatsApp, and Telegram bridges submit normalized requests through `/api/integrations/order-requests`. Credentials are shown once, stored only as hashes, and provider secrets remain outside RPOS.

The founder-only subscription console can select any tenant and configure its subscription status, purchased user-seat limit, and enabled operational modules without joining that tenant's operating scope. Disabled modules are removed from workspace navigation, while the entitlement service provides server-side feature enforcement for protected workflows. Changes are tenant-scoped and appended to that tenant's audit trail. Business administrators can create and deactivate their own users only within the founder-assigned seat limit; they cannot change commercial entitlements.

Procurement includes the reverse communication path: a vendor outbox can queue purchase orders for email, WhatsApp, or Telegram and track queued, sent, failed, and acknowledged states. Provider dispatch remains adapter-owned, so credentials and provider secrets are not stored in RPOS.

For module details see `docs/modules/`; recovery state is in `docs/CURRENT_PROJECT_STATE.md` and `docs/RESUME_PROMPT.md`.
Database recovery procedures are documented in `docs/operations/backup-restore.md` and continuously rehearsed by the test suite.
