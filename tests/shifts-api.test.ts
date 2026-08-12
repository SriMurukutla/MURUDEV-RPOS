import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {openShift} from "../src/lib/operations.ts";
import {registerShiftSnapshot} from "../src/lib/registers.ts";
import type {SessionUser} from "../src/lib/domain.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Avery",email:"admin@rpos.local",role:"Administrator",permissions:["register.manage"],companyId:"company-main",locationId:"location-downtown"};

test("register snapshot is location scoped and exposes the signed-in user's active shift",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-register-snapshot-"));
  process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();
  try{
    await openShift(user,12_500);
    const c=await db();
    await c.execute({sql:"INSERT INTO registers VALUES(?,?,?,?,?)",args:["other-register",user.tenantId,"location-airport","Airport register","ready"]});
    const snapshot=await registerShiftSnapshot(user);
    assert.equal(snapshot.registers.length,1);
    assert.equal(snapshot.registers[0].id,"register-front");
    assert.equal(snapshot.activeShift?.opening_cents,12_500);
    assert.deepEqual(snapshot.movements,[]);
  }finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});
