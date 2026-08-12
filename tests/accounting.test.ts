import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {checkout,openShift} from "../src/lib/operations.ts";
import {createPurchaseOrder,createSupplier,receivePurchaseOrder} from "../src/lib/procurement.ts";
import {listAccounting} from "../src/lib/accounting.ts";
import type {SessionUser} from "../src/lib/domain.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"A",email:"a@b.co",role:"Administrator",permissions:["admin.manage","inventory.manage","register.manage","pos.sell"],companyId:"company-main",locationId:"location-downtown"};
async function fixture(run:()=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),"rpos-accounting-"));process.env.DATABASE_URL=`file:${join(dir,"db")}`;await resetForTests();try{await run()}finally{await resetForTests();await rm(dir,{recursive:true,force:true})}}

test("sale posts one balanced, idempotent journal entry",()=>fixture(async()=>{await openShift(user,0);const input={idempotencyKey:"ledger-sale-001",payments:[{method:"cash" as const,amountCents:1000}],lines:[{itemId:"item-1",quantity:1}]};const sale=await checkout(user,input);await checkout(user,input);const c=await db(),entry=(await c.execute({sql:"SELECT id FROM journal_entries WHERE tenant_id=? AND source_type='pos_sale' AND source_id=?",args:[user.tenantId,sale.saleId]})).rows[0];assert.ok(entry);const totals=(await c.execute({sql:"SELECT sum(debit_cents) debits,sum(credit_cents) credits FROM journal_lines WHERE tenant_id=? AND journal_entry_id=?",args:[user.tenantId,entry.id]})).rows[0];assert.equal(Number(totals.debits),Number(totals.credits));assert.equal(Number(totals.debits),sale.totalCents);assert.equal(Number((await c.execute("SELECT count(*) n FROM journal_entries")).rows[0].n),1)}));

test("goods receipt posts inventory and uninvoiced liability exactly once",()=>fixture(async()=>{const supplier=await createSupplier(user,{name:"Ledger Supply"}),order=await createPurchaseOrder(user,{supplierId:supplier.id,lines:[{itemId:"item-1",quantity:2,unitCostCents:225}]});await receivePurchaseOrder(user,order.id);await receivePurchaseOrder(user,order.id);const data=await listAccounting(user),inventory=data.accounts.find(account=>account.code==="1200"),liability=data.accounts.find(account=>account.code==="2100");assert.equal(Number(inventory?.balance_cents),450);assert.equal(Number(liability?.balance_cents),-450);const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM journal_entries WHERE source_type='goods_receipt'")).rows[0].n),1)}));

test("accounting queries remain tenant isolated",()=>fixture(async()=>{await openShift(user,0);await checkout(user,{idempotencyKey:"ledger-tenant-001",payments:[{method:"cash" as const,amountCents:1000}],lines:[{itemId:"item-1",quantity:1}]});const other=await listAccounting({...user,tenantId:"tenant-other"});assert.equal(other.entries.length,0);assert.equal(other.accounts.every(account=>Number(account.balance_cents)===0),true)}));
