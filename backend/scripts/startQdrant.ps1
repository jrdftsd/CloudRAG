$ErrorActionPreference = 'Stop'
# Codex may launch Windows PowerShell with a PowerShell 7 module path.
if ($PSVersionTable.PSEdition -eq 'Desktop') { $env:PSModulePath = (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\Modules') + [IO.Path]::PathSeparator + $env:PSModulePath }
function Get-QdrantStatus {
  $taskRequest = [Net.HttpWebRequest]::Create('http://127.0.0.1:6333/')
  $taskRequest.Proxy = $null
  $taskRequest.Timeout = 2000
  $taskResponse = $taskRequest.GetResponse()
  try { $taskReader = [IO.StreamReader]::new($taskResponse.GetResponseStream()); try { return ($taskReader.ReadToEnd() | ConvertFrom-Json) } finally { $taskReader.Dispose() } } finally { $taskResponse.Dispose() }
}
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$taskBinary = Join-Path $taskRoot '.tools\qdrant-1.19.1\qdrant.exe'
if (-not (Test-Path -LiteralPath $taskBinary)) { throw 'Qdrant binary missing. Run backend/scripts/installQdrant.ps1 first.' }
$taskInstall = Get-Content -LiteralPath (Join-Path $taskRoot 'config\qdrant-install.json') -Raw | ConvertFrom-Json
if ((Get-FileHash -LiteralPath $taskBinary -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskInstall.executableSha256) { throw 'Qdrant binary checksum differs from the pinned release.' }
try { $taskRunning = Get-QdrantStatus } catch { $taskRunning = $null }
if ($taskRunning) {
  if ($taskRunning.version -ne $taskInstall.version -or $taskRunning.title -notmatch 'qdrant') { throw 'Port 6333 is occupied by an unexpected service/version.' }
  Write-Output ('Qdrant ' + $taskRunning.version + ' is already running.'); exit 0
}
$taskLogs = Join-Path $taskRoot '.local\qdrant\logs'
New-Item -ItemType Directory -Force -Path $taskLogs | Out-Null
$taskConfig = Join-Path $taskRoot 'config\qdrant.local.yaml'
$taskProcess = Start-Process -FilePath $taskBinary -ArgumentList @('--config-path', ('"' + $taskConfig + '"')) -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskLogs 'stdout.log') -RedirectStandardError (Join-Path $taskLogs 'stderr.log')
Set-Content -LiteralPath (Join-Path $taskRoot '.local\qdrant\pid.txt') -Value $taskProcess.Id
for ($taskAttempt = 0; $taskAttempt -lt 40; $taskAttempt++) {
  if ($taskProcess.HasExited) { throw ('Qdrant exited. Inspect logs in ' + $taskLogs) }
  try { $taskRunning = Get-QdrantStatus } catch { $taskRunning = $null }
  if ($taskRunning) { Write-Output ('Qdrant ' + $taskRunning.version + ' ready at http://127.0.0.1:6333; storage in ' + (Join-Path $taskRoot '.local\qdrant')); exit 0 }
  Start-Sleep -Milliseconds 250
}
throw ('Qdrant did not become ready. Inspect ' + $taskLogs)
