# Measure the existing bridge and its PS Eye child. Do not open a second HID connection.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$OutputDirectory,
    [int][ValidateRange(1,600)]$Seconds = 62,
    [string]$Python = (Join-Path $PSScriptRoot '..\..\.venv\Scripts\python.exe')
)
$ErrorActionPreference = 'Stop'
$bridgeId = (Get-NetTCPConnection -State Listen -LocalPort 8765 -LocalAddress 127.0.0.1).OwningProcess
if (@($bridgeId).Count -ne 1) { throw 'Expected one Move Studio listener on 127.0.0.1:8765.' }

function Read-MoveSample {
    $state = Invoke-RestMethod 'http://127.0.0.1:8765/state' -TimeoutSec 4
    $eye = @(Get-CimInstance Win32_Process -Filter "Name='eye_stream.exe' AND ParentProcessId=$bridgeId")
    $ids = @($bridgeId) + @($eye | ForEach-Object ProcessId)
    [pscustomobject]@{
        at = [datetimeoffset]::UtcNow.ToUnixTimeMilliseconds()
        slots = @($state.devices | Where-Object { $_.hz -gt 0 } | ForEach-Object id | Sort-Object)
        eye = [bool]$state.camera.running
        hz = $state.camera.hz
        camframes = $state.camera.frames
        proc = @(Get-Process -Id $ids | Select-Object Id, CPU, WS, ProcessName)
    }
}

$start = Read-MoveSample
if (-not $start.slots.Count) { throw 'No live Move slots.' }
& $Python -B "$PSScriptRoot\capture_osc.py" $OutputDirectory --seconds $Seconds
if ($LASTEXITCODE) { throw 'OSC capture failed.' }
$finish = Read-MoveSample
@($start, $finish) | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $OutputDirectory 'perf.json')
if (($start.slots -join ',') -ne ($finish.slots -join ',') -or $start.eye -ne $finish.eye -or
    ($start.proc.Id -join ',') -ne ($finish.proc.Id -join ',') -or
    ($start.eye -and $finish.camframes -le $start.camframes)) {
    throw 'Bridge, camera or live slot set changed. Repeat this measurement.'
}
$cpuSeconds = ($finish.proc.CPU | Measure-Object -Sum).Sum - ($start.proc.CPU | Measure-Object -Sum).Sum
[pscustomobject]@{
    LiveSlots = $start.slots -join ','
    Camera = $start.eye
    CpuPercentOfOneLogicalCore = [math]::Round(100000 * $cpuSeconds / ($finish.at - $start.at), 2)
    FinalWorkingSetMiB = [math]::Round(($finish.proc.WS | Measure-Object -Sum).Sum / 1MB, 2)
}
