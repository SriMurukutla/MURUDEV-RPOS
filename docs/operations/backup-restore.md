# Backup and restore

RPOS uses SQLite WAL mode. Never copy a live database file directly: use `backupDatabase` from `src/lib/backup.ts`, which invokes SQLite's online backup API and verifies the resulting database with `PRAGMA integrity_check`.

Restore into a stopped application. `restoreDatabase` validates the backup, copies it to a staging file, validates the staged copy, and atomically renames it over the destination. Keep backups outside the application data directory and protect them as production business data. Test recovery regularly; `tests/backup.test.ts` performs a complete backup/restore rehearsal against a seeded fixture.

Before production deployment, the operator must define retention, encryption, off-site storage, monitoring, RPO, and RTO for the target environment.
