# Worldwide Tax Configuration & Calculation Adapter

Status: implemented for RPOS 0.1.0.

Routes: /erp/catalog  
Permissions: catalog.manage  
Dependencies: pricing, company

Tax profiles are tenant-owned records with a code, display name, and deterministic basis-point rate. Catalog creation requires selection of an active profile; the server resolves the rate and stores both the profile link and rate snapshot, so a browser cannot submit an arbitrary tax percentage. Existing taxable and exempt items are migrated to managed profiles. Checkout continues to calculate each line with integer arithmetic and stores the resulting tax snapshot for auditability.

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. Jurisdiction lookup, compound taxes, exemptions by customer certificate, filing, and claims of legal compliance remain deferred.
