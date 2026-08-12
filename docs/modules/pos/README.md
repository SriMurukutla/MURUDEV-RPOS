# Point of Sale

Status: implemented for RPOS 0.1.0.

Routes: /erp/pos, /api/checkout  
Permissions: pos.sell  
Dependencies: inventory, pricing, tax, register

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Checkout supports cash, externally processed card/other tenders, and a cash-plus-card split payment. Each payment is recorded independently, replay validation compares the complete payment allocation, and only the cash portion reaches drawer reconciliation. RPOS stores references, never card numbers or CVV. Run `npm run check` for verification. Payment processing remains a non-provider workflow and receipts are basic representations.
