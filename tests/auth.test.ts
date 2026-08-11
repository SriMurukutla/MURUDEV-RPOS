import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {login,session} from "../src/lib/auth.ts";
import {db,resetForTests} from "../src/lib/db.ts";

async function fixture(name:string,run:()=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),`rpos-${name}-`));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();try{await run();}finally{await resetForTests();await rm(dir,{recursive:true,force:true});}}

test("valid credentials create a usable opaque session",()=>fixture("auth-success",async()=>{const result=await login(" ADMIN@RPOS.LOCAL ","RposDemo!2026");assert.equal(result.status,"success");if(result.status!=="success")return;assert.ok(result.token.length>=40);const user=await session(result.token);assert.equal(user?.tenantId,"tenant-demo");assert.equal(user?.email,"admin@rpos.local");}));

test("five failed attempts durably throttle an email without creating sessions",()=>fixture("auth-limit",async()=>{for(let attempt=0;attempt<5;attempt++)assert.equal((await login("admin@rpos.local","incorrect-password")).status,"invalid");const blocked=await login("ADMIN@RPOS.LOCAL","RposDemo!2026");assert.equal(blocked.status,"limited");if(blocked.status==="limited")assert.ok(blocked.retryAfterSeconds>0&&blocked.retryAfterSeconds<=900);const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions")).rows[0].n),0);assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='denied'")).rows[0].n),5);assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='limited'")).rows[0].n),1);}));

test("unknown and known accounts receive the same invalid result",()=>fixture("auth-enumeration",async()=>{assert.deepEqual(await login("missing@example.com","incorrect-password"),{status:"invalid"});assert.deepEqual(await login("admin@rpos.local","incorrect-password"),{status:"invalid"});}));
