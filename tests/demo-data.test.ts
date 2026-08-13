import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import {demoBusinesses,DEMO_PASSWORD} from "../src/lib/demo-data.ts";
import {login,session} from "../src/lib/auth.ts";

test("optional industry demo pack provisions ten isolated businesses with 100 products each",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"rpos-industry-demos-"));
  process.env.DATABASE_URL=`file:${join(directory,"demo.db")}`;
  process.env.RPOS_SEED_INDUSTRY_DEMOS="1";
  await resetForTests();
  try{
    const client=await db();
    assert.equal(Number((await client.execute("SELECT count(*) count FROM tenants WHERE id LIKE 'tenant-%' AND id!='tenant-demo'")).rows[0].count),demoBusinesses.length);
    for(const business of demoBusinesses){
      const tenant=`tenant-${business.slug}`;
      assert.equal(Number((await client.execute({sql:"SELECT count(*) count FROM items WHERE tenant_id=?",args:[tenant]})).rows[0].count),100);
      assert.equal(Number((await client.execute({sql:"SELECT count(*) count FROM inventory WHERE tenant_id=?",args:[tenant]})).rows[0].count),100);
      assert.equal(Number((await client.execute({sql:"SELECT count(*) count FROM sales WHERE tenant_id=?",args:[tenant]})).rows[0].count),24);
      assert.equal(Number((await client.execute({sql:"SELECT count(*) count FROM tenders WHERE tenant_id=?",args:[tenant]})).rows[0].count),24);
      assert.equal(String((await client.execute({sql:"SELECT currency FROM companies WHERE tenant_id=?",args:[tenant]})).rows[0].currency),business.currency);
      const result=await login(business.email,DEMO_PASSWORD);
      assert.equal(result.status,"success");
      if(result.status==="success")assert.equal((await session(result.token))?.tenantId,tenant);
    }
  }finally{delete process.env.RPOS_SEED_INDUSTRY_DEMOS;await resetForTests();await rm(directory,{recursive:true,force:true});}
});
