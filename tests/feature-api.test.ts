import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {login} from "../src/lib/auth.ts";
import {POST as checkout} from "../src/app/api/checkout/route.ts";

async function fixture(run:(token:string)=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),"rpos-feature-api-"));process.env.DATABASE_URL=`file:${join(dir,"db")}`;await resetForTests();try{const result=await login("admin@rpos.local","RposDemo!2026");assert.equal(result.status,"success");if(result.status!=="success")return;await run(result.token);}finally{await resetForTests();await rm(dir,{recursive:true,force:true});}}

test("disabled feature blocks direct API use even when navigation is bypassed",()=>fixture(async token=>{const c=await db(),now=new Date().toISOString();await c.execute({sql:"INSERT INTO tenant_features VALUES(?,?,?,?,?)",args:["tenant-demo","pos",0,"user-admin",now]});const response=await checkout(new Request("http://localhost/api/checkout",{method:"POST",headers:{cookie:`rpos_session=${token}`,"content-type":"application/json"},body:JSON.stringify({idempotencyKey:"feature-api-001",payments:[{method:"cash",amountCents:100}],lines:[{itemId:"item-1",quantity:1}]})}));assert.equal(response.status,403);assert.match((await response.json()).error.message,/not included/);}));
test("expired subscription blocks direct API use",()=>fixture(async token=>{const c=await db(),now=new Date().toISOString();await c.execute({sql:"INSERT INTO tenant_subscriptions VALUES(?,?,?,?,?,?)",args:["tenant-demo","Expired","active",25,"2025-01-01T00:00:00.000Z",now]});const response=await checkout(new Request("http://localhost/api/checkout",{method:"POST",headers:{cookie:`rpos_session=${token}`,"content-type":"application/json"},body:JSON.stringify({idempotencyKey:"feature-api-expired",payments:[{method:"cash",amountCents:100}],lines:[{itemId:"item-1",quantity:1}]})}));assert.equal(response.status,402);assert.match((await response.json()).error.message,/not active/);}));
