$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -eq 'Desktop') { $env:PSModulePath = (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\Modules') + [IO.Path]::PathSeparator + $env:PSModulePath }
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$taskInstall = Get-Content -LiteralPath (Join-Path $taskRoot 'config\qdrant-install.json') -Raw | ConvertFrom-Json
$taskTools = Join-Path $taskRoot ('.tools\qdrant-' + $taskInstall.version)
New-Item -ItemType Directory -Force -Path $taskTools | Out-Null
$taskArchive = Join-Path $taskTools 'qdrant.zip'
if (-not (Test-Path -LiteralPath $taskArchive)) { Invoke-WebRequest -Uri $taskInstall.archiveUrl -OutFile $taskArchive -TimeoutSec 120 }
if ((Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskInstall.archiveSha256) { throw 'Archive checksum mismatch; no extraction performed.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip = [IO.Compression.ZipFile]::OpenRead($taskArchive)
try {
  foreach ($taskEntry in $taskZip.Entries) {
    $taskTarget = [IO.Path]::GetFullPath((Join-Path $taskTools $taskEntry.FullName))
    if (-not $taskTarget.StartsWith($taskTools + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Archive entry outside installation directory.' }
  }
} finally { $taskZip.Dispose() }
Expand-Archive -LiteralPath $taskArchive -DestinationPath $taskTools -Force
if ((Get-FileHash -LiteralPath (Join-Path $taskTools 'qdrant.exe') -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskInstall.executableSha256) { throw 'Executable checksum mismatch.' }
Write-Output ('Installed checksum-pinned Qdrant ' + $taskInstall.version + ' in ' + $taskTools)
