# Users, Employees, Roles & Permissions

Status: implemented for RPOS 0.1.0.

Routes: /erp/team, /api/admin/users  
Permissions: admin.manage  
Dependencies: identity, company

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. The tender is a non-provider stub and receipts are basic representations.
