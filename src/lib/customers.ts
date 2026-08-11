import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type CustomerInput={displayName:string;email:string|null;phone:string|null;address:{line1:string;city:string;region:string;postalCode:string;countryCode:string}|null;marketingEmail:boolean;marketingSms:boolean;note:string|null};

export async function ensureCustomerSchema(){
  const c=await db();
  const saleColumns=(await c.execute("PRAGMA table_info(sales)")).rows;
  if(!saleColumns.some(column=>column.name==="customer_id"))await c.execute("ALTER TABLE sales ADD COLUMN customer_id TEXT");
  await c.execute("CREATE INDEX IF NOT EXISTS sales_tenant_customer ON sales(tenant_id,customer_id,created_at)");
  await c.execute(`CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_number TEXT NOT NULL,display_name TEXT NOT NULL,email TEXT,phone TEXT,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(tenant_id,customer_number))`);
  await c.execute("CREATE UNIQUE INDEX IF NOT EXISTS customers_tenant_email ON customers(tenant_id,lower(email)) WHERE email IS NOT NULL");
  await c.execute(`CREATE TABLE IF NOT EXISTS customer_addresses(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_id TEXT NOT NULL,line1 TEXT NOT NULL,city TEXT NOT NULL,region TEXT NOT NULL,postal_code TEXT NOT NULL,country_code TEXT NOT NULL,is_primary INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)`);
  await c.execute(`CREATE TABLE IF NOT EXISTS customer_notes(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_id TEXT NOT NULL,author_id TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)`);
  await c.execute(`CREATE TABLE IF NOT EXISTS customer_preferences(customer_id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,marketing_email INTEGER NOT NULL DEFAULT 0,marketing_sms INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL,FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE)`);
  return c;
}

export async function listCustomers(u:SessionUser,query=""){
  const c=await ensureCustomerSchema(),term=`%${query.trim().toLowerCase()}%`;
  return (await c.execute({sql:`SELECT id,customer_number,display_name,email,phone,status,created_at FROM customers WHERE tenant_id=? AND (?='%%' OR lower(display_name) LIKE ? OR lower(coalesce(email,'')) LIKE ? OR lower(coalesce(phone,'')) LIKE ?) ORDER BY display_name LIMIT 200`,args:[u.tenantId,term,term,term,term]})).rows;
}

export async function createCustomer(u:SessionUser,input:CustomerInput){
  const c=await ensureCustomerSchema(),id=randomUUID(),now=new Date().toISOString(),number=`CUS-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0,4).toUpperCase()}`;
  const statements=[{sql:"INSERT INTO customers VALUES(?,?,?,?,?,?,?,?,?)",args:[id,u.tenantId,number,input.displayName,input.email,input.phone,"active",now,now]},{sql:"INSERT INTO customer_preferences VALUES(?,?,?,?,?)",args:[id,u.tenantId,Number(input.marketingEmail),Number(input.marketingSms),now]}];
  if(input.address)statements.push({sql:"INSERT INTO customer_addresses VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,id,input.address.line1,input.address.city,input.address.region,input.address.postalCode,input.address.countryCode,1,now]});
  if(input.note)statements.push({sql:"INSERT INTO customer_notes VALUES(?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,id,u.id,input.note,now]});
  statements.push({sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,u.id,"customer.created","customer",id,randomUUID(),"success",JSON.stringify({customerNumber:number,hasEmail:Boolean(input.email),hasPhone:Boolean(input.phone)}),now]});
  try{await c.batch(statements,"write");}catch(error){if(error instanceof Error&&/customers_tenant_email/.test(error.message))throw Object.assign(new Error("A customer already uses this email address"),{status:409});throw error;}
  return {id,customer_number:number,display_name:input.displayName,email:input.email,phone:input.phone,status:"active",created_at:now};
}

export async function getCustomer(u:SessionUser,id:string){
  const c=await ensureCustomerSchema(),customer=(await c.execute({sql:"SELECT c.*,p.marketing_email,p.marketing_sms FROM customers c JOIN customer_preferences p ON p.customer_id=c.id AND p.tenant_id=c.tenant_id WHERE c.id=? AND c.tenant_id=?",args:[id,u.tenantId]})).rows[0];
  if(!customer)throw Object.assign(new Error("Customer not found"),{status:404});
  const [addresses,notes,history]=await Promise.all([
    c.execute({sql:"SELECT * FROM customer_addresses WHERE tenant_id=? AND customer_id=?",args:[u.tenantId,id]}),
    c.execute({sql:"SELECT body,created_at FROM customer_notes WHERE tenant_id=? AND customer_id=? ORDER BY created_at DESC",args:[u.tenantId,id]}),
    c.execute({sql:"SELECT id,receipt_number,total_cents,created_at FROM sales WHERE tenant_id=? AND customer_id=? ORDER BY created_at DESC LIMIT 50",args:[u.tenantId,id]})
  ]);
  return {...customer,addresses:addresses.rows,notes:notes.rows,history:history.rows,balance:{openBalanceCents:0}};
}
