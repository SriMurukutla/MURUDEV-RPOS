import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {closeShift,openShift} from "../src/lib/operations.ts";
import type {SessionUser} from "../src/lib/domain.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Avery",email:"admin@rpos.local",role:"Administrator",permissions:["register.manage","pos.sell"],companyId:"company-main",locationId:"location-downtown"};

test("shift lifecycle is location scoped, exclusive, and fully audited",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"rpos-register-"));
  process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;
  await resetForTests();
  try{
    const opened=await openShift(user,10_000);
    assert.equal(opened.register_id,"register-front");
    assert.equal((await openShift(user,99)).id,opened.id);
    const otherUser={...user,id:"user-other"};
    await assert.rejects(openShift(otherUser,0),/open shift|UNIQUE constraint/);
    const closed=await closeShift(user,12_345);
    assert.deepEqual({expected:closed.expectedCents,variance:closed.varianceCents},{expected:10_000,variance:2_345});
    const c=await db();
    const events=(await c.execute("SELECT action,detail FROM audit_events WHERE target_type='shift' ORDER BY created_at")).rows;
    assert.deepEqual(events.map(event=>event.action),["shift.opened","shift.closed"]);
    assert.equal(JSON.parse(String(events[1].detail)).closingCents,12_345);
    assert.equal(Number((await c.execute("SELECT variance_cents FROM shift_reconciliations")).rows[0].variance_cents),2_345);
    await assert.rejects(closeShift(user,0),/No open shift/);
  }finally{await resetForTests();await rm(dir,{recursive:true,force:true});}
});
