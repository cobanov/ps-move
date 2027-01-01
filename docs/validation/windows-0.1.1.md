# Move Studio 0.1.1 · Windows x64

1 January 2027 · Windows 11 Pro · Local, unsigned preview for the original PS3 ZCM1. The [previous build](windows-native-preview.md) supplied the hardware observations. This pass used offline checks, saved measurements and a real two-hand drawing. No controller, Bluetooth setting or camera was touched for this pass. None of the ten [acceptance scenarios](../../plan.md#kabul-testleri) has a complete pass for 0.1.1 yet.

## Which build to use

Both editions include the Rust device service, the desktop UI, Air Paint and Neon Hat. They need WebView2. An initial WebView2 setup may require internet access. No Python interpreter, pip, npm, user profiles, drawings or sensor captures are bundled. The standalone Python client and TouchDesigner scripts remain available separately.

| Edition | Files | Use |
| --- | ---: | --- |
| `standard` | 12 | Controller input, orientation, OSC, game and opening saved drawings. No camera helper or libusb. |
| `private-eye` | 14 | Local PS Eye setup, including the existing helper and libusb. Camera access starts only on request. Keep this edition private. |

In `artifacts/windows-x64/0.1.1-<edition>`, keep the **Move Studio** folder together. Export open drawings before quitting. Use **Çıkış** from the tray to leave the previous session, then run **Move Studio.exe** from the chosen folder. Closing the window just hides it. The portable app and MSI use the same profile. Use one edition at a time. For a portable rollback, quit and open the earlier portable build. Restore saved settings if necessary. Installer rollback has yet to be exercised.

**Ayarlar** controls the loopback OSC port and imports selected legacy files. Turn PS Eye off before importing. The app checks the selection, preserves the source files and backs up affected existing files under `%APPDATA%\dev.cobanov.movestudio\before-import-*`. Importing slots does not pair a device. To restore previous values, select the corresponding files from the backup. Use **PNG + JSON** to save a drawing before app exit or page reload. Hiding the window or changing tabs keeps it in memory.

## Checks on this build

| Check | Result |
| --- | --- |
| Rust workspace | Formatting, Clippy with warnings denied and 12 tests passed. Coverage includes invalid settings, backup, localhost access, private previews, sequence tracking, OSC and recenter math. |
| TypeScript, SDK and game | Strict build, four Node tests, preview transitions, lobby and game checks passed. The transport test uses empty device lists to check reply IDs, failure, disconnect, reconnect and shutdown. The website built locally. |
| Edge with WebSockets blocked | Two model canvases and six graphs at 1320×910, 980×720 and 760×560. No horizontal overflow in the rig. The small layout scrolls vertically. Settings opened and closed. |
| Air Paint | An earlier two-hand JSON with 5 and 9 strokes retained all points through hide, restore, navigation and another export. The PNG had a valid header and dimensions of 760×504. Live drawing and in-app WebView download handling remain to be checked. |
| Orientation replay | 5,516 and 5,106 measured samples after warm-up. Normalized quaternion angular differences from the Python reference were 0.0000000° at p95 and maximum at the reported precision. Both paths use VQF. This measures agreement, not physical accuracy. |
| OSC replay | The Python and Rust encoders produced byte-identical bundles on all 46,301 saved samples. 15,334 and 2,726 bundles carried a valid pose with a matching frame. Timestamps were reconstructed from saved relative times. The capture omitted optical quality and gyro bias, so both encoders omitted those optional values. This checks retained fields, not live delivery. |
| TouchDesigner | Python sources parsed. The [receiver](../../examples/touchdesigner/touchdesigner.py) checks frame validity and freshness. The [dual-trigger example](../../examples/touchdesigner/dual_trigger.py) shares its receiver. The updated DATs have not run in TouchDesigner. |
| Packages | Built both editions in succession. The portable executables passed `--check-package` without starting the service. Both MSI file tables passed the allowlist. SHA-256 sums and every portable, ZIP and MSI payload matched after accounting for Tauri's three-byte UNK/MSI bundle marker in memory. |

Each folder contains `SHA256SUMS.txt` for the MSI, ZIP and portable executable, and `Move Studio/Dependencies.json` records the Windows target, native hashes, 293 Cargo graph entries and UI versions. These checksums identify the local builds. They do not establish publisher identity. No suitable local signing certificate was found. Review the [native dependency notes](windows-native-preview.md#packaging-and-limits) and third-party distribution terms before release.

## Reproduce without opening hardware

Use the [desktop build instructions](../../desktop/README.md) and Node 24. Run these commands from the repository root. The optional Python checks are development tools. Keep private recordings outside the checkout. Set `MOVE_PAINT_FILE` to a two-hand drawing and `MOVE_CAPTURE_DIR` to the folder containing the original `slot-*.jsonl.gz` files for the data checks.

```powershell
cargo fmt --manifest-path desktop/Cargo.toml --all --check
cargo clippy --manifest-path desktop/Cargo.toml --workspace --all-targets --locked -- -D warnings
cargo test --manifest-path desktop/Cargo.toml --workspace --locked
npm.cmd run build --prefix desktop/frontend
node --test desktop/frontend/test/offline.mjs
node tests/test-preview.mjs
node tests/games.mjs
./scripts/validation/windows_payload.ps1 -Directory ./artifacts/windows-x64/0.1.1-standard
```

The payload check needs PowerShell 7 and 7-Zip. The Edge check needs Playwright 1.66.1. Omit `--drawing` for a layout-only run. OSC replay uses the legacy Python OSC dependencies and a local Rust example that reads standard input.

```powershell
python scripts/validation/offline_dashboard.py --drawing $env:MOVE_PAINT_FILE
cargo build --manifest-path desktop/Cargo.toml --locked -p move-device --example compare_osc
python -B scripts/validation/replay_osc.py $env:MOVE_CAPTURE_DIR | ./desktop/target/debug/examples/compare_osc.exe
```

## Release gates

- **PKG-01** · The [manual workflow](../../.github/workflows/desktop.yml) includes clean installation, removal, upgrade from 0.1.0, rollback and a persisted setting on a disposable GitHub-hosted Windows runner. It has not run. Verify offline startup on a machine with WebView2 and complete code signing and licensing review. The public link remains unchanged.
- **BT-01, BT-02, IO-01** · Pair one USB target at a time and verify sustained Bluetooth reports, five reconnects, sleep, both slots and actual buttons, lights and vibration. The new path checks the matching target for 12 seconds. It does not write the old registry override or elevate the dashboard. Record failures on a clean host. The earlier devices showed 15 and 374 sequence discontinuities. Check median, p95, repeat and jump counts again before attributing them to radio loss.
- **IMU-01, PWR-01** · Measure stationary drift, slow rotation, both center modes, vibration and the LED sleep and wake thresholds on each wand. Bluetooth reports continue with the sphere off.
- **OSC-01** · Use one UDP receiver on the chosen port. Check both triggers, disconnect and invalid poses, then run one hour with the window hidden. Monitor memory. Validate camera and device cleanup on explicit exit.
- **WEB-01** · Test each browser connection with Studio closed, then investigate coexistence. Check user-granted output on two physical devices. The old captures contain calibrated IMU data and lack raw WebHID reports for a fair browser-filter versus WASM evaluation.
- **CAM-01, ART-01** · Check 50, 75 and 100 cm, short and long obstruction and a two-hand drawing. Display smoothing must never extend the 100 ms optical validity window or bridge a lost stroke. Benchmark the Rust detector against OpenCV using identical input before claiming parity. The existing telemetry contains no camera pixels. Do not record or publish private images for the comparison.
