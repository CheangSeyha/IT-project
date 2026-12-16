# Back up the OpportunityHub database from the Docker Compose "postgres" service (Windows version
# of db-backup.sh; same file format, so either script can restore it).
#
#   .\scripts\db-backup.ps1                -> backups\opphub-YYYYMMDD-HHMMSS.dump
#   .\scripts\db-backup.ps1 -Keep 30
#
# See docs/operations/backup-restore.md.
param(
  [string]$BackupDir = "backups",
  [int]$Keep = 14,            # how many backups to keep; 0 keeps all
  [string]$DbService = "postgres",
  [string]$DbUser = "postgres",
  [string]$DbName = "opportunity_hub"
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Invoke-Compose {
  & docker compose @args
  if ($LASTEXITCODE -ne 0) { throw "docker compose $($args -join ' ') failed (exit $LASTEXITCODE)" }
}

$name = "opphub-$(Get-Date -Format 'yyyyMMdd-HHmmss').dump"
$inside = "/tmp/$name"
New-Item -ItemType Directory -Force $BackupDir | Out-Null

Write-Host "Backing up database '$DbName'..."
Invoke-Compose exec -T $DbService pg_dump -U $DbUser -d $DbName --format=custom --no-owner -f $inside

# Check the dump can be read and holds the main tables before keeping it.
$list = & docker compose exec -T $DbService pg_restore --list $inside
$tables = @($list | Select-String -Pattern 'TABLE public (users|opportunities) ').Count
if ($tables -lt 2) {
  & docker compose exec -T $DbService rm -f $inside
  throw "Backup check failed: the dump is missing the users or opportunities table."
}

Invoke-Compose cp "${DbService}:$inside" (Join-Path $BackupDir $name)
Invoke-Compose exec -T $DbService rm -f $inside

if ($Keep -gt 0) {
  Get-ChildItem $BackupDir -Filter "opphub-*.dump" | Sort-Object LastWriteTime -Descending |
    Select-Object -Skip $Keep | ForEach-Object {
      Remove-Item $_.FullName -Confirm:$false
      Write-Host "Removed old backup: $($_.Name)"
    }
}

$size = [math]::Round((Get-Item (Join-Path $BackupDir $name)).Length / 1KB)
Write-Host "Backup saved: $(Join-Path $BackupDir $name) ($size KB)"
