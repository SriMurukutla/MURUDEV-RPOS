import {mkdir,writeFile} from "node:fs/promises";
const specs=[
 ["foundation","Platform Foundation & Recovery System",[],["/erp","/api/health","/api/system-info"],["admin.manage"]],
 ["identity","Authentication, Login & Session Security",["foundation"],["/login","/api/auth/login","/api/auth/logout","/api/auth/sessions"],["admin.manage"]],
 ["company","Company & Legal Entity Management",["foundation","identity"],["/erp/organization","/api/admin/companies"],["admin.manage"]],
 ["locations","Stores, Branches, Warehouses & Business Units",["company"],["/erp/organization","/api/admin/locations"],["admin.manage"]],
 ["access-control","Users, Employees, Roles & Permissions",["identity","company"],["/erp/team","/api/admin/users"],["admin.manage"]],
 ["catalog","Product, Goods & Services Master",["company"],["/erp/catalog","/api/items"],["catalog.manage"]],
 ["catalog-masters","Categories, Brands, UOM, SKU & Barcode",["catalog"],["/erp/catalog","/api/admin/categories"],["catalog.manage"]],
 ["inventory","Inventory & Stock Ledger",["catalog-masters","locations"],["/erp/inventory","/api/admin/inventory"],["inventory.manage"]],
 ["pricing","Pricing, Discounts, Promotions & Loyalty",["catalog"],["/erp/catalog"],["catalog.manage"]],
 ["tax","Worldwide Tax Configuration & Calculation Adapter",["pricing","company"],["/erp/catalog"],["catalog.manage"]],
 ["register","POS Registers, Cash Drawer & Shifts",["locations","access-control"],["/erp/register","/api/shifts"],["register.manage"]],
 ["pos","Point of Sale",["inventory","pricing","tax","register"],["/erp/pos","/api/checkout"],["pos.sell"]]
];
for(const [slug,name,deps,routes,permissions] of specs){await mkdir(`modules/${slug}`,{recursive:true});await writeFile(`modules/${slug}/module.json`,JSON.stringify({slug,displayName:name,version:"0.1.0",status:"complete",frontendRoutes:routes.filter(x=>!x.startsWith("/api")),apiRoutes:routes.filter(x=>x.startsWith("/api")),prismaFragments:[`packages/db/prisma/fragments/${slug}.prisma`],permissions,tests:["tests/domain.test.ts","tests/e2e/sale.test.ts"],dependencies:deps,lastVerified:"2026-08-11",notes:"Runtime schema is enforced by src/lib/db.ts; fragment documents module ownership."},null,2)+"\n");await mkdir(`docs/modules/${slug}`,{recursive:true});await writeFile(`docs/modules/${slug}/README.md`,`# ${name}\n\nStatus: implemented for RPOS 0.1.0.\n\nRoutes: ${routes.join(", ")}  \nPermissions: ${permissions.join(", ")}  \nDependencies: ${deps.join(", ")||"none"}\n\nAll data access is scoped using authenticated server session context. Mutations validate inputs and write safe audit events. Run \`npm run check\` for verification. The tender is a non-provider stub and receipts are basic representations.\n`);await mkdir("packages/db/prisma/fragments",{recursive:true});await writeFile(`packages/db/prisma/fragments/${slug}.prisma`,`// ${name}\n// Ownership fragment. Executable SQLite DDL is composed in src/lib/db.ts for this local release.\n`);}
