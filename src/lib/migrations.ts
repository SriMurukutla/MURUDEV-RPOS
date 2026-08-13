import type {Client} from "./db.ts";

export const LATEST_SCHEMA_VERSION=22;

type Migration={version:number;name:string;statements:string[]};

const migrations:Migration[]=[
  {version:1,name:"identity-and-register",statements:[
    "CREATE TABLE IF NOT EXISTS user_mfa(user_id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,secret TEXT NOT NULL,recovery_hashes TEXT NOT NULL,enabled_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS mfa_enrollments(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,user_id TEXT NOT NULL,secret TEXT NOT NULL,expires_at TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(tenant_id,user_id))",
    "CREATE TABLE IF NOT EXISTS mfa_challenges(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,used_at TEXT,created_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS tenders(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,sale_id TEXT NOT NULL,shift_id TEXT NOT NULL,method TEXT NOT NULL,amount_cents INTEGER NOT NULL CHECK(amount_cents>=0),provider_reference TEXT,created_at TEXT NOT NULL,UNIQUE(tenant_id,sale_id))",
    "CREATE TABLE IF NOT EXISTS shift_reconciliations(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,shift_id TEXT NOT NULL,opening_cents INTEGER NOT NULL,sales_cents INTEGER NOT NULL,expected_cents INTEGER NOT NULL,counted_cents INTEGER NOT NULL,variance_cents INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(tenant_id,shift_id))",
    "CREATE UNIQUE INDEX IF NOT EXISTS one_open_shift_per_register ON shifts(tenant_id,register_id) WHERE status='open'"
  ]},
  {version:2,name:"customers",statements:[
    "ALTER TABLE sales ADD COLUMN customer_id TEXT",
    "CREATE TABLE customers(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_number TEXT NOT NULL,display_name TEXT NOT NULL,email TEXT,phone TEXT,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(tenant_id,customer_number))",
    "CREATE UNIQUE INDEX customers_tenant_email ON customers(tenant_id,lower(email)) WHERE email IS NOT NULL",
    "CREATE INDEX sales_tenant_customer ON sales(tenant_id,customer_id,created_at)",
    "CREATE TABLE customer_addresses(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_id TEXT NOT NULL,line1 TEXT NOT NULL,city TEXT NOT NULL,region TEXT NOT NULL,postal_code TEXT NOT NULL,country_code TEXT NOT NULL,is_primary INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)",
    "CREATE TABLE customer_notes(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_id TEXT NOT NULL,author_id TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)",
    "CREATE TABLE customer_preferences(customer_id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,marketing_email INTEGER NOT NULL DEFAULT 0,marketing_sms INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)"
  ]},
  {version:3,name:"procurement-and-accounting",statements:[
    "CREATE TABLE suppliers(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,name TEXT NOT NULL,email TEXT,phone TEXT,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,UNIQUE(tenant_id,name))",
    "CREATE TABLE purchase_orders(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,supplier_id TEXT NOT NULL,order_number TEXT NOT NULL,status TEXT NOT NULL,total_cents INTEGER NOT NULL CHECK(total_cents>=0),note TEXT,created_by TEXT NOT NULL,created_at TEXT NOT NULL,received_at TEXT,UNIQUE(tenant_id,order_number))",
    "CREATE TABLE purchase_order_lines(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,purchase_order_id TEXT NOT NULL,item_id TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),received_quantity INTEGER NOT NULL DEFAULT 0 CHECK(received_quantity>=0),unit_cost_cents INTEGER NOT NULL CHECK(unit_cost_cents>=0),UNIQUE(tenant_id,purchase_order_id,item_id))",
    "CREATE TABLE goods_receipts(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,purchase_order_id TEXT NOT NULL,received_by TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(tenant_id,purchase_order_id))",
    "CREATE TABLE accounts(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,UNIQUE(tenant_id,code))",
    "CREATE TABLE journal_entries(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,entry_number TEXT NOT NULL,source_type TEXT NOT NULL,source_id TEXT NOT NULL,description TEXT NOT NULL,posted_by TEXT NOT NULL,posted_at TEXT NOT NULL,UNIQUE(tenant_id,entry_number),UNIQUE(tenant_id,source_type,source_id))",
    "CREATE TABLE journal_lines(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,journal_entry_id TEXT NOT NULL,account_id TEXT NOT NULL,debit_cents INTEGER NOT NULL DEFAULT 0 CHECK(debit_cents>=0),credit_cents INTEGER NOT NULL DEFAULT 0 CHECK(credit_cents>=0),memo TEXT NOT NULL,FOREIGN KEY(journal_entry_id) REFERENCES journal_entries(id),FOREIGN KEY(account_id) REFERENCES accounts(id),CHECK((debit_cents>0 AND credit_cents=0) OR (credit_cents>0 AND debit_cents=0)))",
    "CREATE INDEX journal_lines_tenant_entry ON journal_lines(tenant_id,journal_entry_id)"
  ]},
  {version:4,name:"user-operating-scope",statements:[
    "CREATE TABLE user_location_access(tenant_id TEXT NOT NULL,user_id TEXT NOT NULL,company_id TEXT NOT NULL,location_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(tenant_id,user_id,location_id),FOREIGN KEY(user_id) REFERENCES users(id),FOREIGN KEY(company_id) REFERENCES companies(id),FOREIGN KEY(location_id) REFERENCES locations(id))",
    "INSERT INTO user_location_access(tenant_id,user_id,company_id,location_id,created_at) SELECT u.tenant_id,u.id,l.company_id,l.id,datetime('now') FROM users u JOIN locations l ON l.tenant_id=u.tenant_id"
  ]},
  {version:5,name:"managed-tax-profiles",statements:[
    "CREATE TABLE tax_profiles(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,name TEXT NOT NULL,code TEXT NOT NULL,rate_bps INTEGER NOT NULL CHECK(rate_bps>=0 AND rate_bps<=10000),description TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,UNIQUE(tenant_id,code),UNIQUE(tenant_id,name))",
    "ALTER TABLE items ADD COLUMN tax_profile_id TEXT",
    "INSERT INTO tax_profiles(id,tenant_id,name,code,rate_bps,description,active,created_at) SELECT 'tax-standard-'||id,id,'Standard','STANDARD',825,'Default taxable rate',1,datetime('now') FROM tenants",
    "INSERT INTO tax_profiles(id,tenant_id,name,code,rate_bps,description,active,created_at) SELECT 'tax-exempt-'||id,id,'Tax exempt','EXEMPT',0,'Non-taxable goods and services',1,datetime('now') FROM tenants",
    "UPDATE items SET tax_profile_id=(SELECT CASE WHEN items.tax_bps=0 THEN 'tax-exempt-'||items.tenant_id ELSE 'tax-standard-'||items.tenant_id END)"
  ]},
  {version:6,name:"split-tenders",statements:[
    "ALTER TABLE tenders RENAME TO tenders_single",
    "CREATE TABLE tenders(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,sale_id TEXT NOT NULL,shift_id TEXT NOT NULL,method TEXT NOT NULL,amount_cents INTEGER NOT NULL CHECK(amount_cents>0),provider_reference TEXT,created_at TEXT NOT NULL)",
    "INSERT INTO tenders SELECT * FROM tenders_single",
    "DROP TABLE tenders_single",
    "CREATE INDEX tenders_tenant_sale ON tenders(tenant_id,sale_id)",
    "CREATE INDEX tenders_tenant_shift ON tenders(tenant_id,shift_id,method)"
  ]},
  {version:7,name:"cash-drawer-movements",statements:[
    "CREATE TABLE cash_drawer_movements(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,shift_id TEXT NOT NULL,user_id TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('pay_in','pay_out')),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),reason TEXT NOT NULL,created_at TEXT NOT NULL)",
    "CREATE INDEX cash_drawer_movements_shift ON cash_drawer_movements(tenant_id,shift_id,created_at)"
  ]},
  {version:8,name:"inventory-replenishment-policies",statements:[
    "ALTER TABLE inventory ADD COLUMN reorder_point INTEGER NOT NULL DEFAULT 0 CHECK(reorder_point>=0)",
    "ALTER TABLE inventory ADD COLUMN reorder_quantity INTEGER NOT NULL DEFAULT 0 CHECK(reorder_quantity>=0)",
    "CREATE INDEX inventory_replenishment_queue ON inventory(tenant_id,location_id,reorder_point,on_hand)"
  ]},
  {version:9,name:"omnichannel-order-requests",statements:[
    "CREATE TABLE order_requests(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,customer_id TEXT,channel TEXT NOT NULL CHECK(channel IN ('manual','email','whatsapp','telegram')),external_reference TEXT,contact_name TEXT NOT NULL,contact_value TEXT,request_text TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewing','accepted','declined')),assigned_to TEXT,created_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
    "CREATE UNIQUE INDEX order_requests_external_dedupe ON order_requests(tenant_id,channel,external_reference) WHERE external_reference IS NOT NULL",
    "CREATE INDEX order_requests_queue ON order_requests(tenant_id,location_id,status,created_at)"
  ]},
  {version:10,name:"order-request-integration-credentials",statements:[
    "CREATE TABLE integration_credentials(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,name TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,created_by TEXT NOT NULL,created_at TEXT NOT NULL,last_used_at TEXT,revoked_at TEXT,UNIQUE(tenant_id,location_id,name))",
    "CREATE INDEX integration_credentials_scope ON integration_credentials(tenant_id,location_id,revoked_at)"
  ]},
  {version:11,name:"payment-connectors",statements:[
    "CREATE TABLE payment_connectors(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,name TEXT NOT NULL,provider TEXT NOT NULL CHECK(provider IN ('stripe_terminal','square','adyen','other')),mode TEXT NOT NULL CHECK(mode IN ('test','live')),external_account_ref TEXT,active INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(tenant_id,location_id,name))",
    "CREATE INDEX payment_connectors_scope ON payment_connectors(tenant_id,location_id,active,name)"
  ]},
  {version:12,name:"sales-order-conversion",statements:[
    "CREATE TABLE sales_orders(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,customer_id TEXT,order_request_id TEXT,order_number TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','fulfilled','cancelled')),subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents>=0),tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),total_cents INTEGER NOT NULL CHECK(total_cents>=0),note TEXT NOT NULL DEFAULT '',created_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(tenant_id,order_number),UNIQUE(tenant_id,order_request_id))",
    "CREATE TABLE sales_order_lines(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,sales_order_id TEXT NOT NULL,item_id TEXT NOT NULL,name TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents>=0),tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),total_cents INTEGER NOT NULL CHECK(total_cents>=0),UNIQUE(tenant_id,sales_order_id,item_id),FOREIGN KEY(sales_order_id) REFERENCES sales_orders(id))",
    "CREATE INDEX sales_orders_queue ON sales_orders(tenant_id,location_id,status,created_at)"
  ]},
  {version:13,name:"purchase-order-vendor-deliveries",statements:[
    "CREATE TABLE purchase_order_deliveries(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,purchase_order_id TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('email','whatsapp','telegram')),destination TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sent','acknowledged','failed')),message TEXT NOT NULL,external_reference TEXT,failure_reason TEXT,created_by TEXT NOT NULL,created_at TEXT NOT NULL,sent_at TEXT,acknowledged_at TEXT,updated_at TEXT NOT NULL,FOREIGN KEY(purchase_order_id) REFERENCES purchase_orders(id))",
    "CREATE UNIQUE INDEX purchase_order_active_delivery ON purchase_order_deliveries(tenant_id,purchase_order_id,channel) WHERE status IN ('queued','sent','acknowledged')",
    "CREATE INDEX purchase_order_delivery_outbox ON purchase_order_deliveries(tenant_id,location_id,status,created_at)"
  ]},
  {version:14,name:"sales-order-fulfillment",statements:[
    "ALTER TABLE sales ADD COLUMN sales_order_id TEXT",
    "CREATE UNIQUE INDEX sales_order_sale ON sales(tenant_id,sales_order_id) WHERE sales_order_id IS NOT NULL"
  ]},
  {version:15,name:"sale-returns-and-refunds",statements:[
    "CREATE TABLE sale_returns(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,sale_id TEXT NOT NULL,return_number TEXT NOT NULL,idempotency_key TEXT NOT NULL,reason TEXT NOT NULL,subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents>0),tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),total_cents INTEGER NOT NULL CHECK(total_cents>0),created_by TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(tenant_id,return_number),UNIQUE(tenant_id,idempotency_key))",
    "CREATE TABLE sale_return_lines(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,return_id TEXT NOT NULL,sale_line_id TEXT NOT NULL,item_id TEXT NOT NULL,name TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents>0),tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),total_cents INTEGER NOT NULL CHECK(total_cents>0),FOREIGN KEY(return_id) REFERENCES sale_returns(id))",
    "CREATE TABLE refunds(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,return_id TEXT NOT NULL,sale_id TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('cash','card_manual','other')),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),provider_reference TEXT,created_at TEXT NOT NULL,FOREIGN KEY(return_id) REFERENCES sale_returns(id))",
    "CREATE INDEX sale_returns_sale ON sale_returns(tenant_id,sale_id,created_at)",
    "CREATE INDEX sale_return_lines_sale_line ON sale_return_lines(tenant_id,sale_line_id)",
    "CREATE INDEX refunds_sale_method ON refunds(tenant_id,sale_id,method)"
  ]},
  {version:16,name:"tender-payment-connector-attribution",statements:[
    "ALTER TABLE tenders ADD COLUMN payment_connector_id TEXT",
    "CREATE INDEX tenders_payment_connector ON tenders(tenant_id,payment_connector_id,created_at)"
  ]},
  {version:17,name:"partial-goods-receipts",statements:[
    "ALTER TABLE goods_receipts RENAME TO goods_receipts_single",
    "CREATE TABLE goods_receipts(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,purchase_order_id TEXT NOT NULL,received_by TEXT NOT NULL,created_at TEXT NOT NULL)",
    "INSERT INTO goods_receipts SELECT * FROM goods_receipts_single",
    "DROP TABLE goods_receipts_single",
    "CREATE INDEX goods_receipts_purchase_order ON goods_receipts(tenant_id,purchase_order_id,created_at)"
  ]},
  {version:18,name:"tenant-subscriptions-and-features",statements:[
    "CREATE TABLE tenant_subscriptions(tenant_id TEXT PRIMARY KEY,plan_name TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('trial','active','past_due','suspended','cancelled')),seat_limit INTEGER NOT NULL CHECK(seat_limit>0),current_period_end TEXT,updated_at TEXT NOT NULL,FOREIGN KEY(tenant_id) REFERENCES tenants(id))",
    "CREATE TABLE tenant_features(tenant_id TEXT NOT NULL,feature_key TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),updated_by TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(tenant_id,feature_key),FOREIGN KEY(tenant_id) REFERENCES tenants(id))",
    "INSERT INTO tenant_subscriptions(tenant_id,plan_name,status,seat_limit,current_period_end,updated_at) SELECT id,'Business','active',25,NULL,datetime('now') FROM tenants",
    "CREATE INDEX tenant_features_enabled ON tenant_features(tenant_id,enabled,feature_key)"
  ]},
  {version:19,name:"platform-administrator-boundary",statements:[
    "ALTER TABLE users ADD COLUMN is_platform_admin INTEGER NOT NULL DEFAULT 0 CHECK(is_platform_admin IN (0,1))",
    "UPDATE users SET is_platform_admin=1 WHERE id='user-admin' AND email='admin@rpos.local'"
  ]},
  {version:20,name:"user-lifecycle-timestamps",statements:[
    "ALTER TABLE users ADD COLUMN created_at TEXT",
    "UPDATE users SET created_at=datetime('now') WHERE created_at IS NULL"
  ]},
  {version:21,name:"native-office-documents",statements:[
    "CREATE TABLE office_documents(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,location_id TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('document','spreadsheet','presentation')),title TEXT NOT NULL,content TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),created_by TEXT NOT NULL,updated_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,FOREIGN KEY(tenant_id) REFERENCES tenants(id),FOREIGN KEY(location_id) REFERENCES locations(id))",
    "CREATE INDEX office_documents_workspace ON office_documents(tenant_id,location_id,type,updated_at)"
  ]},
  {version:22,name:"catalog-product-images",statements:[
    "ALTER TABLE items ADD COLUMN image_data_url TEXT",
    "ALTER TABLE items ADD COLUMN image_updated_at TEXT"
  ]}
];

export async function migrate(client:Client){
  client.raw.exec("CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,applied_at TEXT NOT NULL)");
  // Databases created before version tracking may already contain these
  // structures. Baseline only complete legacy groups so upgrades remain safe.
  const has=(type:"table"|"index",name:string)=>Boolean(client.raw.prepare("SELECT 1 FROM sqlite_master WHERE type=? AND name=?").get(type,name));
  const columns=(table:string)=>new Set((client.raw.prepare(`PRAGMA table_info(${table})`).all() as Array<{name:string}>).map(row=>row.name));
  const recorded=Number((client.raw.prepare("SELECT count(*) count FROM schema_migrations").get() as {count:number}).count);
  if(!recorded){
    const legacyVersions:number[]=[];
    if(["user_mfa","mfa_enrollments","mfa_challenges","tenders","shift_reconciliations"].every(name=>has("table",name))&&has("index","one_open_shift_per_register"))legacyVersions.push(1);
    if(columns("sales").has("customer_id")&&["customers","customer_addresses","customer_notes","customer_preferences"].every(name=>has("table",name))&&has("index","customers_tenant_email")&&has("index","sales_tenant_customer"))legacyVersions.push(2);
    if(["suppliers","purchase_orders","purchase_order_lines","goods_receipts","accounts","journal_entries","journal_lines"].every(name=>has("table",name))&&has("index","journal_lines_tenant_entry"))legacyVersions.push(3);
    if(has("table","user_location_access"))legacyVersions.push(4);
    if(has("table","tax_profiles")&&columns("items").has("tax_profile_id"))legacyVersions.push(5);
    if(has("index","tenders_tenant_sale")&&has("index","tenders_tenant_shift"))legacyVersions.push(6);
    if(has("table","cash_drawer_movements")&&has("index","cash_drawer_movements_shift"))legacyVersions.push(7);
    if(columns("inventory").has("reorder_point")&&columns("inventory").has("reorder_quantity")&&has("index","inventory_replenishment_queue"))legacyVersions.push(8);
    if(has("table","order_requests")&&has("index","order_requests_external_dedupe")&&has("index","order_requests_queue"))legacyVersions.push(9);
    if(has("table","integration_credentials")&&has("index","integration_credentials_scope"))legacyVersions.push(10);
    if(has("table","payment_connectors")&&has("index","payment_connectors_scope"))legacyVersions.push(11);
    if(has("table","sales_orders")&&has("table","sales_order_lines")&&has("index","sales_orders_queue"))legacyVersions.push(12);
    if(has("table","purchase_order_deliveries")&&has("index","purchase_order_active_delivery")&&has("index","purchase_order_delivery_outbox"))legacyVersions.push(13);
    if(columns("sales").has("sales_order_id")&&has("index","sales_order_sale"))legacyVersions.push(14);
    if(has("table","sale_returns")&&has("table","sale_return_lines")&&has("table","refunds")&&has("index","sale_returns_sale")&&has("index","sale_return_lines_sale_line")&&has("index","refunds_sale_method"))legacyVersions.push(15);
    if(columns("tenders").has("payment_connector_id")&&has("index","tenders_payment_connector"))legacyVersions.push(16);
    if(has("index","goods_receipts_purchase_order"))legacyVersions.push(17);
    if(has("table","tenant_subscriptions")&&has("table","tenant_features")&&has("index","tenant_features_enabled"))legacyVersions.push(18);
    if(columns("users").has("is_platform_admin"))legacyVersions.push(19);
    if(columns("users").has("created_at"))legacyVersions.push(20);
    if(has("table","office_documents")&&has("index","office_documents_workspace"))legacyVersions.push(21);
    if(columns("items").has("image_data_url")&&columns("items").has("image_updated_at"))legacyVersions.push(22);
    const baseline=client.raw.transaction(()=>{for(const version of legacyVersions){const migration=migrations.find(item=>item.version===version)!;client.raw.prepare("INSERT INTO schema_migrations VALUES(?,?,?)").run(version,migration.name,new Date().toISOString());}});
    baseline();
  }
  const applied=new Set((client.raw.prepare("SELECT version FROM schema_migrations").all() as Array<{version:number}>).map(row=>row.version));
  for(const migration of migrations){
    if(applied.has(migration.version))continue;
    const apply=client.raw.transaction(()=>{
      for(const statement of migration.statements)client.raw.exec(statement);
      client.raw.prepare("INSERT INTO schema_migrations VALUES(?,?,?)").run(migration.version,migration.name,new Date().toISOString());
    });
    apply();
  }
  const version=Number((client.raw.prepare("SELECT COALESCE(max(version),0) version FROM schema_migrations").get() as {version:number}).version);
  if(version!==LATEST_SCHEMA_VERSION)throw new Error(`Unsupported database schema version ${version}`);
}
