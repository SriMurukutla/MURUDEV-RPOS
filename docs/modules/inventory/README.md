# Inventory & Stock Ledger

Status: implemented for RPOS 0.1.0.

Routes: /erp/inventory, /api/admin/inventory  
Permissions: inventory.manage  
Dependencies: catalog-masters, locations

All data access is scoped using authenticated server session context. Managers can transfer stock from their active location to another assigned location in the same company. Transfers update both balances and paired ledger entries atomically, use optimistic versions to reject stale writes, and emit one safe audit event. Mutations validate inputs and write safe audit events. Run `npm run check` for verification.
