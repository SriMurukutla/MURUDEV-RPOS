import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {completeMfaLogin,login,refreshSession,revokeOtherSessions,session} from "../src/lib/auth.ts";
import {totp} from "../src/lib/mfa.ts";
import {db,resetForTests} from "../src/lib/db.ts";

async function fixture(name:string,run:()=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),`rpos-${name}-`));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();try{await run();}finally{await resetForTests();await rm(dir,{recursive:true,force:true});}}

test("valid credentials create a usable opaque session",()=>fixture("auth-success",async()=>{const result=await login(" ADMIN@RPOS.LOCAL ","RposDemo!2026");assert.equal(result.status,"success");if(result.status!=="success")return;assert.ok(result.token.length>=40);const user=await session(result.token);assert.equal(user?.tenantId,"tenant-demo");assert.equal(user?.email,"admin@rpos.local");assert.equal(user?.isPlatformAdmin,true);}));

test("sign-in starts only in an assigned scope and assignment removal revokes access",()=>fixture("auth-assigned-scope",async()=>{
  const c=await db(),now=new Date().toISOString();
  await c.batch([
    {sql:"INSERT INTO locations VALUES(?,?,?,?,?,?)",args:["location-a-unassigned","tenant-demo","company-main","A unassigned branch","store","1 First Street"]},
    {sql:"INSERT INTO locations VALUES(?,?,?,?,?,?)",args:["location-z-assigned","tenant-demo","company-main","Z assigned branch","store","9 Last Street"]},
    {sql:"DELETE FROM user_location_access WHERE tenant_id=? AND user_id=?",args:["tenant-demo","user-admin"]},
    {sql:"INSERT INTO user_location_access VALUES(?,?,?,?,?)",args:["tenant-demo","user-admin","company-main","location-z-assigned",now]}
  ],"write");
  const result=await login("admin@rpos.local","RposDemo!2026");
  assert.equal(result.status,"success");if(result.status!=="success")return;
  assert.equal((await session(result.token))?.locationId,"location-z-assigned");
  await c.execute({sql:"DELETE FROM user_location_access WHERE tenant_id=? AND user_id=? AND location_id=?",args:["tenant-demo","user-admin","location-z-assigned"]});
  assert.equal(await session(result.token),null);
}));

test("an account without an assigned operating scope cannot create a session",()=>fixture("auth-no-scope",async()=>{
  const c=await db();
  await c.execute({sql:"DELETE FROM user_location_access WHERE tenant_id=? AND user_id=?",args:["tenant-demo","user-admin"]});
  await assert.rejects(login("admin@rpos.local","RposDemo!2026"),error=>(error as {status?:number}).status===403);
  assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions")).rows[0].n),0);
}));

test("five failed attempts durably throttle an email without creating sessions",()=>fixture("auth-limit",async()=>{for(let attempt=0;attempt<5;attempt++)assert.equal((await login("admin@rpos.local","incorrect-password")).status,"invalid");const blocked=await login("ADMIN@RPOS.LOCAL","RposDemo!2026");assert.equal(blocked.status,"limited");if(blocked.status==="limited")assert.ok(blocked.retryAfterSeconds>0&&blocked.retryAfterSeconds<=900);const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions")).rows[0].n),0);assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='denied'")).rows[0].n),5);assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='limited'")).rows[0].n),1);}));

test("a successful sign-in resets the rolling failure counter",()=>fixture("auth-limit-reset",async()=>{for(let attempt=0;attempt<4;attempt++)assert.equal((await login("admin@rpos.local","incorrect-password")).status,"invalid");assert.equal((await login("admin@rpos.local","RposDemo!2026")).status,"success");for(let attempt=0;attempt<4;attempt++)assert.equal((await login("admin@rpos.local","incorrect-password")).status,"invalid");assert.equal((await login("admin@rpos.local","RposDemo!2026")).status,"success");const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='limited'")).rows[0].n),0);}));

test("unknown and known accounts receive the same invalid result",()=>fixture("auth-enumeration",async()=>{assert.deepEqual(await login("missing@example.com","incorrect-password"),{status:"invalid"});assert.deepEqual(await login("admin@rpos.local","incorrect-password"),{status:"invalid"});}));

test("an email shared by multiple tenants fails closed instead of selecting an account",()=>fixture("auth-ambiguous-email",async()=>{const c=await db(),now=new Date().toISOString(),passwordHash=String((await c.execute("SELECT password_hash FROM users WHERE id='user-admin'")).rows[0].password_hash);await c.batch([{sql:"INSERT INTO tenants VALUES(?,?,?,?)",args:["tenant-other","Other tenant","active",now]},{sql:"INSERT INTO companies VALUES(?,?,?,?,?,?)",args:["company-other","tenant-other","Other tenant","Other Tenant LLC","USD","America/Chicago"]},{sql:"INSERT INTO locations VALUES(?,?,?,?,?,?)",args:["location-other","tenant-other","company-other","Other store","store","1 Other Street"]},{sql:"INSERT INTO users(id,tenant_id,email,password_hash,name,role,permissions,mfa_enabled,active,is_platform_admin) VALUES(?,?,?,?,?,?,?,?,?,?)",args:["user-other","tenant-other","ADMIN@RPOS.LOCAL",passwordHash,"Other Admin","Administrator","[]",0,1,0]}],"write");assert.deepEqual(await login("admin@rpos.local","RposDemo!2026"),{status:"invalid"});assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions")).rows[0].n),0);assert.equal(Number((await c.execute("SELECT count(*) n FROM login_events WHERE outcome='denied'")).rows[0].n),1);}));

test("a user can revoke every other active session without ending the current one",()=>fixture("auth-revoke",async()=>{const first=await login("admin@rpos.local","RposDemo!2026"),second=await login("admin@rpos.local","RposDemo!2026");assert.equal(first.status,"success");assert.equal(second.status,"success");if(first.status!=="success"||second.status!=="success")return;const user=await session(second.token);assert.ok(user);await revokeOtherSessions(user!,second.token);assert.equal(await session(first.token),null);assert.equal((await session(second.token))?.id,"user-admin");const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions WHERE revoked_at IS NULL")).rows[0].n),1);}));

test("refresh atomically rotates a session and leaves an audit trail",()=>fixture("auth-refresh",async()=>{const signedIn=await login("admin@rpos.local","RposDemo!2026");assert.equal(signedIn.status,"success");if(signedIn.status!=="success")return;const replacement=await refreshSession(signedIn.token);assert.ok(replacement);assert.notEqual(replacement,signedIn.token);assert.equal(await session(signedIn.token),null);assert.equal((await session(replacement!))?.id,"user-admin");assert.equal(await refreshSession(signedIn.token),null);const c=await db();assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions WHERE revoked_at IS NULL")).rows[0].n),1);assert.equal(Number((await c.execute("SELECT count(*) n FROM audit_events WHERE action='identity.session_refreshed'")).rows[0].n),1);}));

test("sessions fail closed when account, tenant, or organization scope is no longer valid",()=>fixture("auth-scope-revocation",async()=>{
  const signIn=async()=>{const result=await login("admin@rpos.local","RposDemo!2026");assert.equal(result.status,"success");if(result.status!=="success")throw new Error("sign-in failed");return result.token;};
  const c=await db();
  const disabledUserToken=await signIn();
  await c.execute("UPDATE users SET active=0 WHERE id='user-admin'");
  assert.equal(await session(disabledUserToken),null);
  await c.execute("UPDATE users SET active=1 WHERE id='user-admin'");

  const suspendedTenantToken=await signIn();
  await c.execute("UPDATE tenants SET status='suspended' WHERE id='tenant-demo'");
  assert.equal(await session(suspendedTenantToken),null);
  await c.execute("UPDATE tenants SET status='active' WHERE id='tenant-demo'");

  const staleScopeToken=await signIn();
  await c.execute("UPDATE locations SET company_id='orphaned-company' WHERE id='location-downtown'");
  assert.equal(await session(staleScopeToken),null);
}));

test("MFA-enabled login creates a session only after a valid one-time challenge",()=>fixture("auth-mfa",async()=>{const c=await db(),secret="3132333435363738393031323334353637383930";await c.batch([{sql:"INSERT INTO user_mfa VALUES(?,?,?,?,?)",args:["user-admin","tenant-demo",secret,"[]",new Date().toISOString()]},{sql:"UPDATE users SET mfa_enabled=1 WHERE id='user-admin'"}],"write");const first=await login("admin@rpos.local","RposDemo!2026");assert.equal(first.status,"mfa_required");assert.equal(Number((await c.execute("SELECT count(*) n FROM sessions")).rows[0].n),0);if(first.status!=="mfa_required")return;assert.equal((await completeMfaLogin(first.challengeToken,"000000")).status,"invalid");const verified=await completeMfaLogin(first.challengeToken,totp(secret));assert.equal(verified.status,"success");if(verified.status==="success")assert.equal((await session(verified.token))?.id,"user-admin");assert.equal((await completeMfaLogin(first.challengeToken,totp(secret))).status,"invalid");}));

test("an MFA recovery code is consumed once",()=>fixture("auth-recovery",async()=>{const c=await db(),secret="3132333435363738393031323334353637383930",recovery="A1B2C3D4E5",{createHash}=await import("node:crypto"),hash=createHash("sha256").update(recovery).digest("hex");await c.batch([{sql:"INSERT INTO user_mfa VALUES(?,?,?,?,?)",args:["user-admin","tenant-demo",secret,JSON.stringify([hash]),new Date().toISOString()]},{sql:"UPDATE users SET mfa_enabled=1 WHERE id='user-admin'"}],"write");const first=await login("admin@rpos.local","RposDemo!2026");if(first.status!=="mfa_required")return assert.fail();assert.equal((await completeMfaLogin(first.challengeToken,recovery)).status,"success");const second=await login("admin@rpos.local","RposDemo!2026");if(second.status!=="mfa_required")return assert.fail();assert.equal((await completeMfaLogin(second.challengeToken,recovery)).status,"invalid");}));
