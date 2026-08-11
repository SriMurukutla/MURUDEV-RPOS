# Supplier procurement

RPOS now supports a tenant- and location-scoped replenishment loop: create suppliers, issue purchase orders with integer minor-unit costs, and receive an order once. Receiving is atomic: the order, receipt, inventory balances, stock ledger, and audit event commit together or not at all. Repeated receipt requests return the existing result without increasing stock again.

Routes: `/erp/procurement`, `/api/procurement`. Access uses the existing `inventory.manage` permission. Partial receipts, supplier invoices, approvals, and accounts payable remain future work.
