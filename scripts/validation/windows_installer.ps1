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
function Assert-MovePreview {
    $p = Start-Process -FilePath $exePath -ArgumentList '--check-package' -PassThru -Wait -WindowStyle Hidden
    if ($p.ExitCode -ne 0){ throw 'Installed asset verification failed.' }
}
function Assert-MoveSettings {
    if ((Get-Content -LiteralPath "$profileDir/.idle.json" -Raw).Trim() -ne '180') { throw 'User preferences changed.' }
}
Invoke-MoveInstaller '/i' $msi
try {
    Assert-MovePreview
    $currentHash = (Get-FileHash -LiteralPath $exePath).Hash
    New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
    Set-Content -LiteralPath "$profileDir/.idle.json" -Value '180'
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
