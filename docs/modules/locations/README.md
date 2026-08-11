# Stores, Branches, Warehouses & Business Units

Status: implemented for RPOS 0.1.0.

Routes: /erp/organization, /api/admin/locations  
Permissions: admin.manage  
Dependencies: company

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. The tender is a non-provider stub and receipts are basic representations.
