# Authentication, Login & Session Security

Status: implemented for RPOS 0.1.0.

Routes: /login, /api/auth/login, /api/auth/logout, /api/auth/sessions  
Permissions: admin.manage  
Dependencies: foundation

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. The tender is a non-provider stub and receipts are basic representations.
