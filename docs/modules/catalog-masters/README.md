# Categories, Brands, UOM, SKU & Barcode

Status: implemented for RPOS 0.1.0.

Routes: /erp/catalog, /api/admin/categories  
Permissions: catalog.manage  
Dependencies: catalog

All data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run `npm run check` for verification. The tender is a non-provider stub and receipts are basic representations.
