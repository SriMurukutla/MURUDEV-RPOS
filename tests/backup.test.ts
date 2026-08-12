import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backupDatabase, restoreDatabase } from "../src/lib/backup.ts";
import { db, resetForTests } from "../src/lib/db.ts";

test("backup and restore rehearsal preserves an accepted fixture", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rpos-recovery-"));
  const live = join(directory, "live.db"), backup = join(directory, "backups", "accepted.db"), restored = join(directory, "restored.db");
  process.env.DATABASE_URL = `file:${live}`;
  await resetForTests();
  const client = await db();
  await client.execute({ sql: "UPDATE inventory SET on_hand=? WHERE item_id=?", args: [17, "item-1"] });
  await resetForTests();

  const manifest = await backupDatabase(live, backup);
  assert.equal(manifest.integrity, "ok");
  assert.ok(manifest.sourceBytes > 0);
  await restoreDatabase(backup, restored);

  const recovered = new Database(restored, { readonly: true });
  assert.equal(recovered.pragma("integrity_check", { simple: true }), "ok");
  assert.equal(recovered.prepare("SELECT on_hand FROM inventory WHERE item_id=?").pluck().get("item-1"), 17);
  assert.equal(recovered.prepare("SELECT count(*) FROM users").pluck().get(), 1);
  recovered.close();
  await rm(directory, { recursive: true, force: true });
});
