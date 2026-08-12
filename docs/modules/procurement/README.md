# Supplier procurement

RPOS now supports a tenant- and location-scoped replenishment loop: create suppliers, issue purchase orders with integer minor-unit costs, and receive an order once. Receiving is atomic: the order, receipt, inventory balances, stock ledger, and audit event commit together or not at all. Repeated receipt requests return the existing result without increasing stock again.

Purchase orders also have a tenant/location-scoped vendor outbox for email, WhatsApp, and Telegram. Staff queue a destination and message, then record sent, failed, and supplier-acknowledged states plus an external reference. RPOS stores no provider secrets and does not claim direct delivery: an external adapter performs the provider call while RPOS owns the auditable lifecycle and prevents duplicate active deliveries per order/channel.

Routes: `/erp/procurement`, `/api/procurement`. Access uses the existing `inventory.manage` permission. Partial receipts, supplier invoices, approvals, accounts payable, and a hosted outbound adapter remain future work.
