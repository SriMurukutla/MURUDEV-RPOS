# Order intake integrations

Administrators create location-scoped adapter credentials in **Settings → Order intake integrations**. The plaintext credential is shown once; RPOS stores its SHA-256 hash, last-use time, and revocation state. Revocation is immediate and audited.

Adapters send `POST /api/integrations/order-requests` with `Authorization: Bearer <credential>` and JSON fields `channel` (`email`, `whatsapp`, or `telegram`), `externalReference`, `contactName`, optional `contactValue`, and `requestText`. The provider message/update identifier must be the external reference. Replaying the same tenant/channel/reference returns `409` and does not duplicate the request.

Provider OAuth tokens, webhook signing secrets, mailbox credentials, and message content beyond the normalized request are not stored here. Deploy each provider adapter separately, validate its signed webhook or mailbox authorization there, and keep its secrets in the deployment secret manager.
