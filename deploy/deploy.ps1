<#
.SYNOPSIS
  Puts bookcase on the server over SSH (Windows PowerShell 5.1 or later).

.DESCRIPTION
  -Setup   prepares a fresh Ubuntu server once (deploy/setup.sh): asks for the
           web address and the Google settings.
  (none)   deploys a version: the latest version tag by default, or -Ref.
           The code is taken from git (committed work only), built on the
           server, and the database is updated.
  -Backup  downloads the newest daily database backup to -BackupDir.

.EXAMPLE
  .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem -Setup
.EXAMPLE
  .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem
.EXAMPLE
  .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem -Ref main
.EXAMPLE
  .\deploy\deploy.ps1 -Server bookcase-me.italynorth.cloudapp.azure.com -Key $HOME\Downloads\bookcase_key.pem -Backup
#>
param(
  [Parameter(Mandatory = $true)] [string] $Server,
  [Parameter(Mandatory = $true)] [string] $Key,
  [string] $User = 'azureuser',
  [string] $Ref,
  [switch] $Setup,
  [switch] $Backup,
  [string] $BackupDir = (Join-Path $HOME 'bookcase-backups')
)
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$target = "$User@$Server"
$sshOptions = @('-i', $Key, '-o', 'StrictHostKeyChecking=accept-new')

function Invoke-Checked([string] $exe, [string[]] $arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) { throw "$exe failed (exit code $LASTEXITCODE)" }
}

function Invoke-Ssh([string] $command, [switch] $Interactive) {
  $extra = if ($Interactive) { @('-t') } else { @() }
  Invoke-Checked 'ssh' ($sshOptions + $extra + @($target, $command))
}

if (-not (Test-Path $Key)) { throw "Key file not found: $Key" }

if ($Backup) {
  $name = (& ssh @sshOptions $target 'sudo ls -1t /var/backups/bookcase | head -n 1')
  if ($LASTEXITCODE -ne 0 -or -not $name) { throw 'No backup found on the server yet (the first one is made overnight).' }
  $name = $name.Trim()
  New-Item -ItemType Directory -Force $BackupDir | Out-Null
  Invoke-Ssh "sudo install -m 600 -o $User /var/backups/bookcase/$name /tmp/$name"
  Invoke-Checked 'scp' ($sshOptions + @("${target}:/tmp/$name", (Join-Path $BackupDir $name)))
  Invoke-Ssh "rm -f /tmp/$name"
  Write-Host "Backup saved: $(Join-Path $BackupDir $name)"
  return
}

if ($Setup) {
  # Upload with Unix line endings, whatever git did to the file on Windows.
  $script = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'setup.sh')) -replace "`r`n", "`n"
  $local = Join-Path $env:TEMP 'bookcase-setup.sh'
  [IO.File]::WriteAllText($local, $script)
  Invoke-Checked 'scp' ($sshOptions + @($local, "${target}:/tmp/bookcase-setup.sh"))
  Remove-Item $local
  Invoke-Ssh 'sudo bash /tmp/bookcase-setup.sh; status=$?; rm -f /tmp/bookcase-setup.sh; exit $status' -Interactive
  return
}

# ---------- deploy a version ----------

if (-not $Ref) {
  $Ref = (& git -C $repo describe --tags --abbrev=0 --match 'v*')
  if ($LASTEXITCODE -ne 0 -or -not $Ref) { throw 'No version tag found; pass -Ref (e.g. -Ref main).' }
  $Ref = $Ref.Trim()
}
& git -C $repo rev-parse --verify --quiet "$Ref^{commit}" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Unknown git ref: $Ref" }
if (-not (& git -C $repo ls-tree --name-only $Ref 'deploy/update.sh')) { throw "$Ref has no deploy/update.sh (it predates the deployment scripts); deploy a newer version." }

$version = $Ref -replace '[^\w.-]', '_'
$archiveName = "bookcase-$version.tar.gz"
$archive = Join-Path $env:TEMP $archiveName
Write-Host "Packing $Ref..."
Invoke-Checked 'git' @('-C', $repo, 'archive', '--format=tar.gz', '-o', $archive, $Ref)
try {
  Invoke-Checked 'scp' ($sshOptions + @($archive, "${target}:/tmp/$archiveName"))
} finally {
  Remove-Item $archive -ErrorAction SilentlyContinue
}
# update.sh comes from the same version as the code.
Invoke-Ssh "tar -xzOf /tmp/$archiveName deploy/update.sh | sudo bash -s -- /tmp/$archiveName $version"
Write-Host "Deployed $Ref to https://$Server"
