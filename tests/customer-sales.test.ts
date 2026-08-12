import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createCustomer,getCustomer} from "../src/lib/customers.ts";
import {db,resetForTests} from "../src/lib/db.ts";
import {checkout,openShift} from "../src/lib/operations.ts";
import type {SessionUser} from "../src/lib/domain.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Avery",email:"admin@rpos.local",role:"Administrator",permissions:["admin.manage","register.manage","pos.sell"],companyId:"company-main",locationId:"location-downtown"};

test("checkout links a tenant-safe customer and exposes purchase history",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-customer-sale-"));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();
  try{
    const customer=await createCustomer(user,{displayName:"Jamie Rivera",email:"jamie@example.com",phone:null,address:null,marketingEmail:false,marketingSms:false,note:null});
    await openShift(user,0);
    const sale=await checkout(user,{idempotencyKey:"customer-sale-001",customerId:customer.id,payments:[{method:"cash",amountCents:1000}],lines:[{itemId:"item-1",quantity:1}]});
    assert.equal(sale.customer?.name,"Jamie Rivera");
    const profile=await getCustomer(user,customer.id);
    assert.equal(profile.history.length,1);assert.equal(profile.history[0].receipt_number,sale.receiptNumber);
    const c=await db();assert.equal(String((await c.execute("SELECT customer_id FROM sales")).rows[0].customer_id),customer.id);
  }finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});

test("checkout rejects a customer outside the authenticated tenant",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-customer-scope-"));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();
  try{
    const c=await db(),now=new Date().toISOString();await c.execute("CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,customer_number TEXT NOT NULL,display_name TEXT NOT NULL,email TEXT,phone TEXT,status TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)");await c.execute({sql:"INSERT INTO customers VALUES(?,?,?,?,?,?,?,?,?)",args:["outside-customer","other-tenant","CUS-OTHER","Private Customer",null,null,"active",now,now]});
    await openShift(user,0);
    await assert.rejects(checkout(user,{idempotencyKey:"customer-scope-001",customerId:"outside-customer",payments:[{method:"cash",amountCents:1000}],lines:[{itemId:"item-1",quantity:1}]}),/not available/);
    assert.equal(Number((await c.execute("SELECT count(*) n FROM sales")).rows[0].n),0);
  }finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});
