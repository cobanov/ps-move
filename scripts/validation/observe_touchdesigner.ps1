# Observe Studio without binding the OSC port or opening any devices.
# This checks sender progress and receiver ownership. Inspect MOVE_POSE in TD for actual consumption.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Report,
    [ValidateRange(5,86400)][int]$Seconds = 3600
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (Test-Path -LiteralPath $Report) { throw 'Choose a new CSV report.' }
$owner = @(Get-NetTCPConnection -State Listen -LocalPort 8765 -LocalAddress 127.0.0.1)
if ($owner.Count -ne 1) { throw 'Start one local Move Studio instance.' }
$studio = Get-Process -Id $owner[0].OwningProcess
$timer = [Diagnostics.Stopwatch]::StartNew()
$previous = $null
$interruptions = 0
do {
    $state = Invoke-RestMethod 'http://127.0.0.1:8765/state' -TimeoutSec 4
    if (!$state.ready -or $studio.HasExited) { throw 'Studio stopped.' }
    $port = [int]$state.osc
    $receivers = @(Get-NetUDPEndpoint -LocalPort $port -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalAddress -in '127.0.0.1','0.0.0.0','::' } |
        Select-Object -ExpandProperty OwningProcess -Unique)
    if ($receivers.Count -ne 1) { throw 'Expected a single TouchDesigner UDP receiver.' }
    $td = Get-Process -Id $receivers[0]
    if ($td.ProcessName -ne 'TouchDesigner') { throw 'The OSC destination does not belong to TouchDesigner.' }
    if ($previous -and ($port -ne $previous.port -or $td.Id -ne $previous.receiver)) {
        throw 'Receiver or destination changed.'
    }
    $studio.Refresh()
    $row = [ordered]@{
        seconds = [math]::Round($timer.Elapsed.TotalSeconds, 2)
        port = $port
        receiver = $td.Id
        sent = $state.sent
        studioPrivateMiB = [math]::Round($studio.PrivateMemorySize64 / 1MB, 2)
        receiverPrivateMiB = [math]::Round($td.PrivateMemorySize64 / 1MB, 2)
        warning = [bool]$state.error
    }
    $ok = !$row.warning -and (!$previous -or $row.sent -gt $previous.sent)
    foreach ($id in 0,1) {
        $live = @($state.devices | Where-Object { $_.id -eq $id -and $_.link -eq 'Bluetooth' -and $_.hz -gt 0 })
        $frames = "frames$id"
        $breaks = "breaks$id"
        $row[$frames] = if ($live.Count -eq 1) { $live[0].frames } else { 0 }
        $row[$breaks] = if ($live.Count -eq 1) { $live[0].stats.streamBreaks } else { -1 }
        if (!$row[$frames] -or ($previous -and ($row[$frames] -le $previous[$frames] -or
            $row[$breaks] -ne $previous[$breaks]))) { $ok = $false }
    }
    if (!$ok) { $interruptions++ }
    $row.continuous = $ok
    [pscustomobject]$row | Export-Csv -LiteralPath $Report -Append -NoTypeInformation
    $previous = $row
    if ($row.seconds -ge $Seconds) { break }
    Start-Sleep -Seconds 5
} while ($true)
if ($interruptions) { throw "$interruptions samples show a warning, a break or missing progress. Review $Report." }
"Observed both senders for $($row.seconds) seconds. Check memory trends and the live channels in TouchDesigner."
