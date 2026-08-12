import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {dashboardData,locationRegisters,locationSales} from "../src/lib/reporting.ts";
import type {SessionUser} from "../src/lib/domain.ts";

test("dashboard reporting cannot leak another location's sales or shifts",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-reporting-"));
  process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;
  await resetForTests();
  try {
    const c=await db(),now=new Date().toISOString(),day=now.slice(0,10);
    await c.batch([
      {sql:"INSERT INTO locations VALUES(?,?,?,?,?,?)",args:["location-uptown","tenant-demo","company-main","Uptown","store","1 North St"]},
      {sql:"INSERT INTO registers VALUES(?,?,?,?,?)",args:["register-uptown","tenant-demo","location-uptown","Uptown register","ready"]},
      {sql:"INSERT INTO shifts VALUES(?,?,?,?,?,?,?,?,?)",args:["shift-uptown","tenant-demo","register-uptown","user-admin","open",0,null,now,null]},
      {sql:"INSERT INTO sales(id,tenant_id,location_id,shift_id,user_id,idempotency_key,receipt_number,subtotal_cents,tax_cents,total_cents,tendered_cents,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",args:["sale-uptown","tenant-demo","location-uptown","shift-uptown","user-admin","uptown-key","UPTOWN-1",100,0,100,100,now]}
    ],"write");
    const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Avery",email:"admin@rpos.local",role:"Administrator",permissions:[],companyId:"company-main",locationId:"location-downtown"};
    const result=await dashboardData(user,day);
    assert.equal(Number(result.stats.sales),0);
    assert.deepEqual(result.recent,[]);
    assert.equal(result.shift,null);
    assert.deepEqual(await locationSales(user),[]);
    const registers=await locationRegisters(user);
    assert.equal(registers.length,1);
    assert.equal(String(registers[0].name),"Front counter");
  } finally {await resetForTests();await rm(dir,{recursive:true,force:true});}
});
