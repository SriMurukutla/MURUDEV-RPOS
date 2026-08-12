import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import Database from "better-sqlite3";
import {db,resetForTests} from "../src/lib/db.ts";
import {LATEST_SCHEMA_VERSION} from "../src/lib/migrations.ts";

test("a clean database applies every migration and passes integrity checks",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-migrations-clean-"));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();
  try{const c=await db(),versions=(await c.execute("SELECT version FROM schema_migrations ORDER BY version")).rows.map(row=>Number(row.version));assert.deepEqual(versions,Array.from({length:LATEST_SCHEMA_VERSION},(_,index)=>index+1));assert.equal(versions.at(-1),LATEST_SCHEMA_VERSION);assert.equal((await c.execute("PRAGMA integrity_check")).rows[0].integrity_check,"ok");const tables=new Set((await c.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.map(row=>String(row.name)));for(const name of ["customers","purchase_orders","goods_receipts","journal_entries","mfa_challenges","tax_profiles","cash_drawer_movements","order_requests","integration_credentials","payment_connectors","sales_orders","sales_order_lines","purchase_order_deliveries"])assert.ok(tables.has(name),`${name} was not migrated`);assert.equal(Number((await c.execute("SELECT count(*) n FROM tax_profiles WHERE tenant_id='tenant-demo'")).rows[0].n),2);assert.ok((await c.execute("PRAGMA table_info(inventory)")).rows.some(row=>row.name==="reorder_point"));assert.ok((await c.execute("PRAGMA table_info(tenders)")).rows.some(row=>row.name==="payment_connector_id"));}
  finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});

test("an unversioned legacy database is baselined without losing data",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-migrations-legacy-")),path=join(dir,"test.db");process.env.DATABASE_URL=`file:${path}`;await resetForTests();
  try{const initial=await db();await initial.execute({sql:"INSERT INTO suppliers VALUES(?,?,?,?,?,?,?)",args:["legacy-supplier","tenant-demo","Legacy Supplier",null,null,"active",new Date().toISOString()]});await resetForTests();const raw=new Database(path);raw.exec("DROP TABLE schema_migrations");raw.close();const upgraded=await db();assert.equal(Number((await upgraded.execute("SELECT count(*) count FROM schema_migrations")).rows[0].count),LATEST_SCHEMA_VERSION);assert.equal(String((await upgraded.execute("SELECT name FROM suppliers WHERE id='legacy-supplier'")).rows[0].name),"Legacy Supplier");}
  finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});
