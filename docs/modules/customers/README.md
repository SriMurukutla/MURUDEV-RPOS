# Customer CRM

Tenant-scoped profiles, addresses, notes, and contact consent at `/erp/customers`, backed by `/api/customers` and `/api/customers/:id`. Creation is atomic and safely audited.

POS checkout can optionally attach an active customer from the authenticated tenant. The relationship is included in idempotency checks and receipt responses, and customer details expose the latest 50 linked purchases. Verify with `npm run check`.
