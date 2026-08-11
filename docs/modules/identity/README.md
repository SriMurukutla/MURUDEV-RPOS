# Authentication, Login & Session Security

Status: implemented for RPOS 0.1.0.

Routes: /login, /api/auth/login, /api/auth/logout, /api/auth/sessions  
Permissions: admin.manage  
Dependencies: foundation

All data access is scoped using authenticated server session context. Sessions are opaque, revocable, expire after eight hours, and can be atomically rotated through `POST /api/auth/refresh`; rotation revokes the prior token and records a safe audit event. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. The tender is a non-provider stub and receipts are basic representations.

MFA enrollment secrets are generated and retained server-side in a ten-minute, user-scoped pending enrollment. The confirmation request accepts only the current authenticator code, so the browser cannot substitute an attacker-controlled secret. Successful confirmation consumes the pending enrollment atomically and returns one-time recovery codes.

All API mutations pass through a centralized request boundary that rejects cross-site browser requests using `Origin` and Fetch Metadata. This supplements the HTTP-only, `SameSite=Lax` session cookie; authorization remains mandatory in each handler.
