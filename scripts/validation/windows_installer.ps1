# Only on an ephemeral GitHub-hosted Windows runner. Do not run on a user's PC.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Installer,
    [Parameter(Mandatory)][string]$PreviousInstaller
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This install and uninstall check requires a disposable GitHub-hosted runner.'
}
$msi = (Resolve-Path -LiteralPath $Installer).Path
$previous = (Resolve-Path -LiteralPath $PreviousInstaller).Path
if ($msi -eq $previous) { throw 'Expected two distinct installers.' }
$folder = Join-Path $env:ProgramFiles 'Move Studio'
$profileDir = Join-Path $env:APPDATA 'dev.cobanov.movestudio'
if ((Test-Path $folder) -or (Test-Path $profileDir)) {throw 'A clean runner is required.'}
function Invoke-MoveInstaller([string]$Action,[string]$msi) {
    $process = Start-Process msiexec.exe -ArgumentList @($Action,('"' + $msi + '"'),'/qn','/norestart') -PassThru -Wait -WindowStyle Hidden
    if ($process.ExitCode -ne 0){throw "Windows Installer returned $($process.ExitCode)"}
}
$exePath = Join-Path $folder 'move-studio.exe'
$drawing = Join-Path $env:USERPROFILE 'Downloads/Move-Studio-keep.json'
function Assert-MovePreview {
    # Exclude the checkout and developer tools from the child process search path.
    $start = [Diagnostics.ProcessStartInfo]::new($exePath, '--check-package')
    $start.UseShellExecute = $false
    $start.WorkingDirectory = $folder
    $start.WindowStyle = 'Hidden'
    $start.Environment['PATH'] = "$env:SystemRoot\System32;$env:SystemRoot"
    $p = [Diagnostics.Process]::Start($start)
    try {
        if (!$p.WaitForExit(30000)) { throw 'Installed package check timed out.' }
        if ($p.ExitCode -ne 0){ throw "Installed asset verification failed ($($p.ExitCode))." }
    } finally { $p.Dispose() }
}
function Assert-MoveSettings {
    if ((Get-FileHash -LiteralPath $drawing).Hash -ne $drawingHash) { throw 'Saved file changed.' }
    if ((Get-Content -LiteralPath "$profileDir/.idle.json" -Raw).Trim() -ne '180') { throw 'User preferences changed.' }
}
Invoke-MoveInstaller '/i' $msi
try {
    Assert-MovePreview
    & python "$PSScriptRoot/installed_window.py" $exePath
    if ($LASTEXITCODE) { throw 'Installed startup check failed.' }
    $currentHash = (Get-FileHash -LiteralPath $exePath).Hash
    New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
    Set-Content -LiteralPath "$profileDir/.idle.json" -Value '180'
    # Retention sentinel only. Drawing import and export are checked separately in Edge.
    New-Item -ItemType Directory -Force -Path (Split-Path $drawing) | Out-Null
    New-Item -ItemType File -Path $drawing -Value '{"keep":true}' | Out-Null
    $drawingHash = (Get-FileHash -LiteralPath $drawing).Hash
} finally {
    Invoke-MoveInstaller '/x' $msi
}
if (Test-Path -LiteralPath $exePath) {throw 'Executable survived uninstallation.'}
Assert-MoveSettings

# Only the new version supports the offline mode. Never launch the older one.
$installed = $null
try {
    Invoke-MoveInstaller '/i' $previous
    $installed = $previous
    $oldHash = (Get-FileHash -LiteralPath $exePath).Hash
    if ($oldHash -eq $currentHash) {throw 'Expected different builds.'}
    Assert-MoveSettings
    Invoke-MoveInstaller '/i' $msi
    $installed = $msi
    if ((Get-FileHash -LiteralPath $exePath).Hash -ne $currentHash) {throw 'Upgrade failed.'}
    Assert-MovePreview
    Assert-MoveSettings
    Invoke-MoveInstaller '/i' $previous
    $installed = $previous
    if ((Get-FileHash -LiteralPath $exePath).Hash -ne $oldHash) {throw 'Rollback failed.'}
    Assert-MoveSettings
} finally {
    if ($installed) { Invoke-MoveInstaller '/x' $installed }
}
if (Test-Path -LiteralPath $exePath) {throw 'Previous executable survived uninstallation.'}
Assert-MoveSettings
