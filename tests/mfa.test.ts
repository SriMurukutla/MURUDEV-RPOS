import test from "node:test";
import assert from "node:assert/strict";
import {base32,newMfaSecret,newRecoveryCodes,provisioningUri,totp,verifyTotp} from "../src/lib/mfa.ts";
import {db,resetForTests} from "../src/lib/db.ts";
import {mkdtemp,rm} from "node:fs/promises";import {tmpdir} from "node:os";import {join} from "node:path";

test("TOTP accepts the current time window and rejects malformed or stale codes",()=>{const secret="3132333435363738393031323334353637383930";const at=1_700_000_000_000,code=totp(secret,at);assert.match(code,/^\d{6}$/);assert.equal(verifyTotp(secret,code,at),true);assert.equal(verifyTotp(secret,"12345",at),false);assert.equal(verifyTotp(secret,code,at+120_000),false);});
test("MFA enrollment material is authenticator compatible and recovery codes are unique",()=>{const secret=newMfaSecret(),codes=newRecoveryCodes(),uri=provisioningUri(secret,"admin@example.com");assert.equal(Buffer.from(secret,"hex").length,20);assert.match(base32(secret),/^[A-Z2-7]+$/);assert.match(uri,/^otpauth:\/\/totp\/RPOS:admin%40example\.com\?/);assert.equal(codes.length,8);assert.equal(new Set(codes).size,8);});
test("database provisions durable MFA enrollment storage",async()=>{const dir=await mkdtemp(join(tmpdir(),"rpos-mfa-"));process.env.DATABASE_URL=`file:${join(dir,"test.db")}`;await resetForTests();const c=await db();assert.equal(String((await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='user_mfa'")).rows[0].name),"user_mfa");await resetForTests();await rm(dir,{recursive:true,force:true});});
