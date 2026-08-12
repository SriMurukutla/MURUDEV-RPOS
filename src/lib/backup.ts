import Database from "better-sqlite3";
import { copyFile, mkdir, rename, stat } from "node:fs/promises";
import { dirname } from "node:path";

export type BackupManifest = { createdAt: string; sourceBytes: number; integrity: "ok" };

function openChecked(path: string, readonly = false) {
  const database = new Database(path, { readonly, fileMustExist: true });
  const result = database.pragma("integrity_check", { simple: true });
  if (result !== "ok") {
    database.close();
    throw new Error(`Database integrity check failed: ${String(result)}`);
  }
  return database;
}

export async function backupDatabase(source: string, destination: string): Promise<BackupManifest> {
  if (source === destination) throw new Error("Backup destination must differ from the live database");
  await mkdir(dirname(destination), { recursive: true });
  const database = openChecked(source, true);
  try {
    await database.backup(destination);
  } finally {
    database.close();
  }
  const copy = openChecked(destination, true);
  copy.close();
  return { createdAt: new Date().toISOString(), sourceBytes: (await stat(source)).size, integrity: "ok" };
}

export async function restoreDatabase(backup: string, destination: string): Promise<void> {
  if (backup === destination) throw new Error("Restore source must differ from the destination");
  const checked = openChecked(backup, true);
  checked.close();
  await mkdir(dirname(destination), { recursive: true });
  const staged = `${destination}.restore-${process.pid}`;
  await copyFile(backup, staged);
  const stagedDatabase = openChecked(staged, true);
  stagedDatabase.close();
  await rename(staged, destination);
}
