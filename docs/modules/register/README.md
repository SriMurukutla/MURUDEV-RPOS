# POS Registers, Cash Drawer & Shifts

Status: implemented for RPOS 0.1.0.

Routes: /erp/register, /api/shifts  
Permissions: register.manage  
Dependencies: locations, access-control

All data access is scoped using authenticated server session context. Shifts support opening float, cash sale totals, auditable paid-in/paid-out movements, expected-cash reconciliation, and variance capture. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. External card tenders record references only and receipts are basic representations.
