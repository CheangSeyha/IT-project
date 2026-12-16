# Database backup and restore (demo server)

Task T89 · 16 Dec 2026 · Luy Lyhor

The demo database (PostgreSQL in Docker Compose) holds every user, listing, bookmark and application. These scripts back it up and restore it in one command each. They work on a Linux server and on a Windows laptop.

| Script | Use on |
| --- | --- |
| `scripts/db-backup.sh` and `scripts/db-restore.sh` | Linux, macOS, or Git Bash on Windows |
| `scripts/db-backup.ps1` and `scripts/db-restore.ps1` | Windows PowerShell |

Both pairs make the same kind of file, so a backup made by one can be restored by the other. Run them from the project folder while `docker compose` is running.

## Make a backup

```bash
./scripts/db-backup.sh
```
```powershell
.\scripts\db-backup.ps1
```

This saves `backups/opphub-YYYYMMDD-HHMMSS.dump`. A backup of the demo data is about 50 KB.

**What the script does:**
- Checks that the file can be read and contains the users and listings tables. If not, it deletes the file and fails, so you never keep a broken backup without knowing.
- Keeps the newest **14** backups and deletes older ones. To change this, run `KEEP=30 ./scripts/db-backup.sh` or `.\scripts\db-backup.ps1 -Keep 30`. `0` keeps all of them.

> **`backups/` is in `.gitignore`. Never commit a backup:** it contains users' emails and password hashes. Copy backups somewhere other than the server, such as a team Google Drive folder with restricted access, so that losing the server doesn't lose the backups too.

## Restore a backup

```bash
./scripts/db-restore.sh backups/opphub-20261216-020000.dump
```
```powershell
.\scripts\db-restore.ps1 backups\opphub-20261216-020000.dump
```

It asks you to type `RESTORE`. Run it with no file name to list the available backups.

**What happens:**
1. Checks the backup file can be read.
2. **Saves the current database to `backups/before-restore/`** (the newest 5 are kept). If you restored the wrong file, restore that one to undo it.
3. Stops the backend, so nobody writes to the database during the restore.
4. Deletes the database, creates it again empty, and loads the backup.
5. Starts the backend. On start, the backend upgrades an older backup to the current database version and rebuilds the search index.

At the end it prints how many users and listings were restored. Sign in and check the site looks right.

To skip the question (in another script), add `--yes` (bash) or `-Yes` (PowerShell).

## Back up automatically every day

**Linux server (cron):** run `crontab -e`, then add this line. Change `/srv/opphub` to your project folder.

```
0 2 * * * cd /srv/opphub && ./scripts/db-backup.sh >> backups/backup.log 2>&1
```

It runs at 02:00 every night and writes its output to `backups/backup.log`.

**Windows laptop (Task Scheduler):** run this once in PowerShell, with your own project path:

```powershell
schtasks /Create /SC DAILY /ST 02:00 /TN "OpportunityHub DB backup" /TR "powershell -NoProfile -ExecutionPolicy Bypass -File 'D:\path\to\IT-project\scripts\db-backup.ps1'"
```

The laptop must be on, with Docker running, at that time.

## Before the demo

1. **The night before:** take a backup and copy it off the server. Name a copy `demo-ready.dump`.
2. **After a rehearsal** (test sign-ups, deleted listings): restore `demo-ready.dump` so the demo starts clean.
3. **If something breaks during the demo:** restore the latest backup. It takes under a minute for demo-sized data.

## Settings

Both scripts take the same settings: environment variables for the `.sh` scripts, parameters for the `.ps1` scripts. The defaults match `docker-compose.yml`.

| Setting | Default | Meaning |
| --- | --- | --- |
| `BACKUP_DIR` / `-BackupDir` | `backups` | Where backups go (backup script only) |
| `KEEP` / `-Keep` | `14` | How many backups to keep; `0` = all (backup script only) |
| `DB_SERVICE` / `-DbService` | `postgres` | Compose service that runs PostgreSQL |
| `DB_USER` / `-DbUser` | `postgres` | Database user |
| `DB_NAME` / `-DbName` | `opportunity_hub` | Database name |
| `BACKEND_SERVICE` / `-BackendService` | `backend` | Compose service stopped during a restore |

## Test record

Tested on 16 Dec 2026 against `docker compose` PostgreSQL 15 with the demo data (4 users, 13 listings):

| Test | Result |
| --- | --- |
| Backup with both scripts | Pass: about 50 KB file, checked |
| Old backups removed when there are more than `KEEP` | Pass |
| Damage the data (delete 10 listings, overwrite all names), then restore with the bash script | Pass: 4 users and 13 listings back, names correct |
| The same with the PowerShell script | Pass |
| Restore asks for `RESTORE`; any other answer cancels and changes nothing | Pass |
| Restore with a missing file shows usage and changes nothing | Pass |
| Current database saved to `backups/before-restore/` before every restore | Pass |
| Backend starts normally on the restored database | Pass |
