# Windows · ZCM1 reference measurements

**1 January 2027** · Windows 11 Pro x64, build 26300 · Intel Wireless Bluetooth · PS3 ZCM1 · PS Eye · PS Move API 4.0.12

The migration starts from [dee2937](https://github.com/cobanov/ps-move/commit/dee2937a676485ad98e798191435db6e6e5a215f). The running desktop had the earlier flat Python layout. Its measurements belong to that installation. The first 16 hexadecimal characters of each installed file’s SHA-256 identify the source used.

| move.py | tracking.py | osc_bridge.py | dashboard.py | optical.py |
| --- | --- | --- | --- | --- |
| `5BF7DB95F64EDF1A` | `150B20B7A857735A` | `A7B978DC14CF8A4C` | `3818C769E400AD29` | `4CE4B53697A8EFFB` |

## One connected wand

The local receiver listened on loopback UDP 9000 for 62 seconds per run. Move 01 was on Bluetooth. The frame rate uses the interval between the first and last received bundles. p95 uses the nearest rank. The gap column counts skipped values in the bridge’s OSC frame counter. A zero cannot rule out earlier radio or HID loss.

| PS Eye | Span | Reports | Hz | Median gap | p95 gap | OSC gaps | CPU | Working set |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 61.993 s | 5,350 | 86.28 | 10.36 ms | 18.84 ms | 0 | 4.94% | 79.48 MiB |
| On, 59.8 fps | 61.983 s | 5,326 | 85.91 | 10.50 ms | 18.96 ms | 0 | 19.13% | 97.34 MiB |

CPU is summed process time divided by wall time, with one logical core at 100%. The final working set includes the bridge and its PS Eye child when present. Browser and recorder costs are excluded. The panel was open for the camera run. Motion, trigger pressure and preview load varied between runs, so these figures describe the sessions and cannot isolate the camera’s overhead.

- The first run had 5,350 still frames and a trigger value of 52–53. Avoid resting the next wand on its trigger when testing idle detection.
- With the camera running, 5,290 of 5,326 reports carried an optical observation. Tracking recovered after a short interruption. All reports in both runs contained a four-component quaternion.
- A separate 74.981 s motion session produced 6,455 reports at 86.08 Hz. The trigger covered 0–255 with 107 distinct values. MOVE and T were observed. Peak absolute gyro components were 6.312, 13.759 and 3.997 rad/s. The optical flag dropped and returned several times. This does not establish spatial accuracy or recovery latency.
- The follow-up 89.989 s session had 7,763 reports, including 4,318 marked idle. No simultaneous face-button press was recorded. No electrical power measurement was made.

## Two connected wands

After the restart, both controllers sent independent Bluetooth reports during the same 62-second PS Eye measurement. The camera averaged 59.9 fps. Combined CPU use was 26.79% of a logical core and the final working set was 85.04 MiB. Both triggers covered 0–255. The camera-off comparison is still pending.

| Wand | Span | Reports | Hz | Median gap | p95 gap | OSC gaps | Quaternions | Optical observations |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Move 01 | 61.994 s | 5,432 | 87.61 | 10.69 ms | 18.07 ms | 0 | 5,432 | 2,235 |
| Move 02 | 61.979 s | 5,289 | 85.32 | 10.90 ms | 20.41 ms | 0 | 5,289 | 2,726 |

The wands moved in and out of optical tracking. No ground truth was recorded for whether each sphere was in view. The observation counts measure availability in this run. They do not establish tracker accuracy.

## Checks and limits

| Check | Observed result |
| --- | --- |
| Installed Python build | 14 tests passed, both Node test files passed |
| Repository reference | 16 Python tests passed, both Node test files passed |
| Rust `check` | The Windows SDK archive and DLL digests matched. Version initialization and required symbols passed. |
| Rust `read` with Studio stopped | Identified one ZCM1 USB preview. Returned an error for the missing Bluetooth source. No live native sample was captured. |
| Rust `read` with Studio running | Refused before loading the SDK or opening devices. |
| Rust `bridge` | Initially Move 02 USB only. After Move 01 reconnected, two separate checks measured 86 and 88 Hz for Move 01, trigger 0 and no pressed buttons. Move 02 initially remained USB-only. A later two-wand snapshot pair measured 87.31 and 78.00 Hz over Bluetooth. |
| Reference replay | Pending a direct Bluetooth recording with both IMU halves. OSC contains only one half and omits the HID sequence. |

The machine restarted between the OSC sessions and the native USB test. The installed Studio was reopened using its normal launcher. The migration worktree contains no user settings, camera images, serial numbers or raw captures.

## Repeat the measurement

Use the existing Python bridge, stop any other receiver on UDP 9000 and leave the camera setting unchanged throughout each run. The [sampler](../../scripts/validation/measure_windows.ps1) only reads local status and OSC. It does not open a wand or change camera state. Use unique output directories outside the repository.

```powershell
# Run from the repository root after Python setup.
$out = Join-Path $env:TEMP ("move-one-off-" + (Get-Date -Format yyyyMMdd-HHmmss))
.\scripts\validation\measure_windows.ps1 -OutputDirectory $out -Seconds 62
```

Repeat with one wand and PS Eye enabled, then two Bluetooth wands with PS Eye on and off. Verify the frame span exceeds 60 seconds per slot, check for camera interruptions and inspect `osc.json` and `perf.json`. The sampler checks the endpoints. A mid-run device reset, missing slot, short span or camera restart invalidates the affected comparison. Keep the data private and share only aggregate results. See the [native probe](../../desktop/README.md) for the next test.
