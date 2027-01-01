# OSC input

The [0.1.2 Windows preview](validation/windows-0.1.2.md) preserves the UDP addresses and adds `version: 1` to the local JSON envelope. Use one UDP receiver per port. The Rust CLI and legacy Studio both reserve port 8765. A jump in the native HID sequence can occur even when the bridge frame counter is continuous.

In the Windows preview, **Ayarlar** changes the UDP port and remembers it across sessions. The destination stays on the same machine. Use the same port in TouchDesigner. Changing it sends a final disconnected status to the old port. The local WebSocket command is `oscPort`, with an integer from 1 through 65535.

Run [touchdesigner.py](../examples/touchdesigner/touchdesigner.py) once in a Text DAT, then run [dual_trigger.py](../examples/touchdesigner/dual_trigger.py) in that same network. View `move_demo`. Move 01 changes the circle radius and Move 02 changes its colour. `MOVE_POSE` exposes `move1_trigger` and `move2_trigger` even without optical tracking. They return to zero on disconnect or after 150 ms with no new frame. Only one OSC receiver is created. Close the standalone OSC Air Paint receiver before opening this network. The integrated Studio canvas uses WebSocket and can stay open.

Start Move Studio and listen on UDP `127.0.0.1:9000`. Read one bundle per reported controller frame. Prefix each path below with `/move/0/` for Move 01 or `/move/1/` for Move 02. For example, `/move/1/trigger` is the second wand's pressure. Dashboard side swapping changes presentation.

| Path | Values |
| --- | --- |
| `connected`, `usb` | Live connection and USB status flags. A USB preview alone supplies no live pose. |
| `frame`, `hz` | Report counter and measured frequency for this slot |
| `idle` | 1 when idle light saving is active |
| `battery` | Codes 0–4 for successive 20% bands, 5 for 100%, 238 charging, 239 full |
| `trigger`, `trigger_raw` | Normalized 0–1 and integer 0–255 |
| `button/<name>` | 0 or 1 for triangle, circle, cross, square, select, start, ps, move or t |
| `calibrated` | Factory sensor calibration is available |
| `accel`, `gyro` | Calibrated XYZ in g and radians per second |
| `accel_raw`, `gyro_raw` | Alternative XYZ counts when calibration is unavailable |
| `mag` | Magnetometer XYZ counts |
| `quat` | Orientation W X Y Z when available |
| `tracked` | A current optical observation exists |
| `position` | Sphere centre in metres, X right, Y up, Z away from the lens |
| `uv`, `diameter` | Mirrored image coordinates normalized to the frame, sphere diameter in pixels |
| `optical_quality`, `optical_age_ms` | Observation quality and age in milliseconds |
| `pose_valid`, `pose_frame` | Validity flag and matching report number |
| `pose` | Seven values, position X Y Z followed by quaternion W X Y Z |

**Handle loss explicitly.** Consume `pose` only if `connected` and `pose_valid` are 1 and `pose_frame` equals `frame` in the same bundle. Expire stale input locally. Air Paint uses 150 ms. Receivers may retain old values for paths that disappear. Clear a drawing segment when validity drops and restart it on recovery.

## TouchDesigner

For an empty network, paste [touchdesigner.py](../examples/touchdesigner/touchdesigner.py) into a Text DAT and run it once. Inspect `move_osc` and `MOVE` for channels and `MOVE_POSE` for the processed output. Keep this receiver closed when using [Air Paint](../examples/air-paint/README.md), which reads the bundles directly. The two workflows share port 9000 by default.

### Observing a Windows session

Keep one OSC In CHOP running in TouchDesigner. Set its port to match **Ayarlar**, check that both trigger channels react independently, then hide Studio using the window close button. **Çıkış** stops the bridge. With both controllers streaming, run this from the repository root in PowerShell.

```powershell
$report = Join-Path $env:TEMP ("move-observer-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".csv")
./scripts/validation/observe_touchdesigner.ps1 -Report $report -Seconds 3600
```

The [observer](../scripts/validation/observe_touchdesigner.ps1) samples frame counts, stream breaks, OSC send progress, receiver ownership and process memory every five seconds. It does not bind the UDP port. Inspect memory over time and confirm `move1_live`, `move2_live` and the trigger channels inside `MOVE_POSE`. Sender progress alone cannot prove TouchDesigner consumed a packet. Use [check_live_osc.py](../scripts/validation/check_live_osc.py) in a separate session with the port free for byte-level comparisons.

For Python without an OSC receiver, [client.py](../src/bridge/client.py) exposes `state()`, `updates()` and `command()` using the local HTTP and WebSocket endpoints.
