# Replace the OpportunityHub database with a backup (Windows version of db-restore.sh).
#
#   .\scripts\db-restore.ps1 backups\opphub-20261216-020000.dump         (asks you to type RESTORE)
#   .\scripts\db-restore.ps1 backups\opphub-20261216-020000.dump -Yes    (no question)
#
# Saves the current database to backups\before-restore\ first, so a wrong restore can be undone.
# See docs/operations/backup-restore.md.
param(
  [Parameter(Position = 0)][string]$File,
  [switch]$Yes,
  [string]$DbService = "postgres",
  [string]$DbUser = "postgres",
  [string]$DbName = "opportunity_hub",
  [string]$BackendService = "backend"
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Invoke-Compose {
  & docker compose @args
  if ($LASTEXITCODE -ne 0) { throw "docker compose $($args -join ' ') failed (exit $LASTEXITCODE)" }
}

# For steps allowed to fail (no backend container). Windows PowerShell 5.1 turns a redirected
# native stderr line into a terminating error under "Stop", so relax it for this call only.
function Invoke-ComposeOptional {
  $ErrorActionPreference = "Continue"
  & docker compose @args 2>&1 | Out-Null
  return $LASTEXITCODE
}

if (-not $File -or -not (Test-Path $File)) {
  Write-Host "Usage: .\scripts\db-restore.ps1 <backup.dump> [-Yes]"
  Write-Host "Backups available:"
  Get-ChildItem backups -Filter "opphub-*.dump" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 10 | ForEach-Object { Write-Host "  backups\$($_.Name)" }
  exit 1
}

if (-not $Yes) {
  Write-Host "This REPLACES everything in database '$DbName' with: $File"
  if ((Read-Host "Type RESTORE to continue") -ne "RESTORE") { Write-Host "Cancelled. Nothing changed."; exit 1 }
}

$inside = "/tmp/restore.dump"

Write-Host "1/5 Checking the backup file..."
Invoke-Compose cp $File "${DbService}:$inside"
Invoke-Compose exec -T $DbService pg_restore --list $inside | Out-Null

Write-Host "2/5 Saving the current database first (backups\before-restore\)..."
& "$PSScriptRoot\db-backup.ps1" -BackupDir "backups\before-restore" -Keep 5 -DbService $DbService -DbUser $DbUser -DbName $DbName

Write-Host "3/5 Stopping the backend..."
Invoke-ComposeOptional stop $BackendService | Out-Null

Write-Host "4/5 Loading the backup..."
Invoke-Compose exec -T $DbService psql -U $DbUser -d postgres -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS `"$DbName`" WITH (FORCE);"
Invoke-Compose exec -T $DbService psql -U $DbUser -d postgres -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE `"$DbName`";"
Invoke-Compose exec -T $DbService pg_restore -U $DbUser -d $DbName --no-owner --exit-on-error $inside
Invoke-Compose exec -T $DbService rm -f $inside

Write-Host "5/5 Starting the backend..."
if ((Invoke-ComposeOptional start $BackendService) -ne 0) { Write-Host "   (no backend container here: start the backend yourself)" }

$counts = (& docker compose exec -T $DbService psql -U $DbUser -d $DbName -tA -F " " `
  -c "SELECT (SELECT count(*) FROM users), (SELECT count(*) FROM opportunities);").Trim().Split(" ")
Write-Host "Restored ${File}: $($counts[0]) users, $($counts[1]) listings."
