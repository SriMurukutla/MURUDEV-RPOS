import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {listAuditEvents} from "../src/lib/audit.ts";
import {GET} from "../src/app/api/audit/route.ts";
import {login} from "../src/lib/auth.ts";
import type {SessionUser} from "../src/lib/domain.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",companyId:"company-main",locationId:"location-downtown",email:"admin@rpos.local",name:"Avery Morgan",role:"Administrator",permissions:["admin.manage"],isPlatformAdmin:true};
async function fixture(run:()=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),"rpos-audit-"));process.env.DATABASE_URL=`file:${join(dir,"db")}`;await resetForTests();try{await run()}finally{await resetForTests();await rm(dir,{recursive:true,force:true})}}

test("audit explorer is tenant scoped, searchable, and paginated",()=>fixture(async()=>{const c=await db(),now=new Date().toISOString();await c.batch([{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:["audit-one","tenant-demo","user-admin","catalog.item_created","item","item-1","request-1","success",JSON.stringify({sku:"LAT-OAT"}),now]},{sql:"INSERT INTO tenants VALUES(?,?,?,?)",args:["tenant-other","Other","active",now]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:["audit-other","tenant-other","user-other","secret.action","item","secret-item","request-2","success","{}",now]}],"write");const result=await listAuditEvents(user,{query:"LAT",limit:1});assert.equal(result.events.length,1);assert.equal(result.events[0].actor_name,"Avery Morgan");assert.deepEqual(result.events[0].detail,{sku:"LAT-OAT"});assert.ok(result.facets.some(row=>row.action==="catalog.item_created"));assert.equal(JSON.stringify(result).includes("secret"),false)}));

test("audit API requires an administrator session",()=>fixture(async()=>{let response=await GET(new Request("http://localhost/api/audit"));assert.equal(response.status,401);const signedIn=await login("admin@rpos.local","RposDemo!2026");assert.equal(signedIn.status,"success");if(signedIn.status!=="success")return;response=await GET(new Request("http://localhost/api/audit",{headers:{cookie:`rpos_session=${signedIn.token}`}}));assert.equal(response.status,200);assert.ok(Array.isArray((await response.json()).data.events))}));
