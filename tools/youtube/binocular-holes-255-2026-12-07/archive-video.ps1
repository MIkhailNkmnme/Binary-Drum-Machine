# v0.001: pass the existing DPAPI R2 profile only to the upload child process.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$File, [Parameter(Mandatory=$true)][string]$Proof, [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{64}$')][string]$Sha256)
$ErrorActionPreference = 'Stop'
$connectionDirectory = Join-Path $env:APPDATA 'Zerkalius\connections'
$config = Get-Content -LiteralPath (Join-Path $connectionDirectory 'r2.config.json') -Raw | ConvertFrom-Json
if ($config.endpoint -cnotmatch '^https://[a-f0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com$' -or $config.bucket -cne 'zerkalius-media' -or $config.publicBase -cne 'https://media.1001100.online') { throw 'Unexpected R2 configuration' }
$credential = Import-Clixml -LiteralPath (Join-Path $connectionDirectory 'r2.credentials.xml')
if ($credential -isnot [System.Management.Automation.PSCredential]) { throw 'Invalid DPAPI profile' }
function Quote-Argument([string]$Value) {
    return '"' + ([regex]::Replace(([regex]::Replace($Value, '(\\*)"', '$1$1\"')), '(\\+)$', '$1$1')) + '"'
}
$info = New-Object System.Diagnostics.ProcessStartInfo
$info.FileName = Join-Path $env:LOCALAPPDATA 'Zerkalius\media-publish\venv\Scripts\python.exe'
$childArgs = @('-u', (Join-Path $PSScriptRoot 'archive_video.py'), '--file', $File, '--proof', $Proof, '--sha256', $Sha256)
$info.Arguments = (($childArgs | ForEach-Object { Quote-Argument $_ }) -join ' ')
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$info.RedirectStandardOutput = $true
$info.RedirectStandardError = $true
$info.StandardOutputEncoding = [Text.Encoding]::UTF8
$info.StandardErrorEncoding = [Text.Encoding]::UTF8
$info.EnvironmentVariables['PYTHONUTF8'] = '1'
$info.EnvironmentVariables['ZERKALIUS_R2_ACCESS_ID'] = $credential.UserName
$info.EnvironmentVariables['ZERKALIUS_R2_SECRET'] = $credential.GetNetworkCredential().Password
$info.EnvironmentVariables['ZERKALIUS_R2_ENDPOINT'] = $config.endpoint
$process = New-Object System.Diagnostics.Process
$process.StartInfo = $info
try {
    $null = $process.Start()
    $outputTask = $process.StandardOutput.ReadToEndAsync()
    $errorTask = $process.StandardError.ReadToEndAsync()
    $process.WaitForExit()
    Write-Output $outputTask.GetAwaiter().GetResult()
    $childError = $errorTask.GetAwaiter().GetResult()
    if ($process.ExitCode -ne 0) { throw "Archive upload failed: $childError" }
} finally {
    $info.EnvironmentVariables.Remove('ZERKALIUS_R2_ACCESS_ID')
    $info.EnvironmentVariables.Remove('ZERKALIUS_R2_SECRET')
    $credential = $null
    $process.Dispose()
}
