import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POST } from "../src/app/api/auth/login/route.ts";
import { db, resetForTests } from "../src/lib/db.ts";

async function fixture(name: string, run: () => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), `rpos-login-api-${name}-`));
  process.env.DATABASE_URL = `file:${join(dir, "test.db")}`;
  await resetForTests();
  try { await run(); } finally { await resetForTests(); await rm(dir, { recursive: true, force: true }); }
}

const request = (body: unknown) => new Request("http://rpos.local/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("login API returns a visible, cache-safe invalid-credentials error", () => fixture("invalid", async () => {
  const response = await POST(request({ email: "admin@rpos.local", password: "incorrect-password" }));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { error: { code: "INVALID_CREDENTIALS", message: "The sign-in details are incorrect or expired" } });
}));

test("login API explains when an account has no operating scope", () => fixture("scope", async () => {
  const connection = await db();
  await connection.execute({ sql: "DELETE FROM user_location_access WHERE tenant_id=? AND user_id=?", args: ["tenant-demo", "user-admin"] });
  const response = await POST(request({ email: "admin@rpos.local", password: "RposDemo!2026" }));
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: { code: "SCOPE_UNAVAILABLE", message: "This account has no available operating location. Contact an administrator." } });
}));
