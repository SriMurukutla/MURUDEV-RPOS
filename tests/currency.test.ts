import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {companyCurrency,currencies,isCurrencyCode,updateCompanyCurrency} from "../src/lib/currency.ts";
import {db,resetForTests} from "../src/lib/db.ts";
import type {SessionUser} from "../src/lib/domain.ts";
const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Avery",email:"admin@rpos.local",role:"Administrator",permissions:["admin.manage"],companyId:"company-main",locationId:"location-downtown"};
async function fixture(run:()=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),"rpos-currency-"));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();try{await run();}finally{await resetForTests();await rm(dir,{recursive:true,force:true});}}
test("runtime exposes the complete supported ISO currency catalog",()=>{assert.ok(currencies.length>140);assert.equal(isCurrencyCode("USD"),true);assert.equal(isCurrencyCode("eur"),true);assert.equal(isCurrencyCode("ZZZ"),false);assert.ok(currencies.find(option=>option.code==="JPY")?.name);});
test("company currency change is tenant scoped, idempotent, and audited",()=>fixture(async()=>{assert.equal(await companyCurrency(user),"USD");assert.deepEqual(await updateCompanyCurrency(user,"EUR"),{currency:"EUR",previousCurrency:"USD",changed:true});assert.equal(await companyCurrency(user),"EUR");assert.equal((await updateCompanyCurrency(user,"eur")).changed,false);const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM audit_events WHERE action='company.currency_changed'")).rows[0].n),1);await assert.rejects(updateCompanyCurrency({...user,tenantId:"tenant-other"},"GBP"),/not found/);await assert.rejects(updateCompanyCurrency(user,"ZZZ"),/valid ISO/);}));
