# Move Studio 0.1.2 · Windows x64 validation

1 January 2027 · Unsigned test build for the original PS3 ZCM1. The public download still points to the previous source setup. This build does not require Python at runtime. The validation scripts and the optional TouchDesigner examples can use Python.

## What changed

The bridge avoids further device enumeration when both slots are streaming. It marks a silent stream inactive after 250 ms, allows a brief recovery window and separates long stream breaks from short sequence jumps. A new session resets motion and input history. Pairing checks the selected target before reporting success. See the [device manager](../../desktop/crates/move-device/src/native/hub.rs) and [Windows pairing code](../../desktop/crates/move-device/src/pair.rs).

Both sphere colours have independent masks. The [Rust detector](../../desktop/crates/move-device/src/optical/contours.rs) closes small holes, follows the external contour, checks circularity and rejects clipped candidates. Display smoothing stays separate from the 100 ms optical validity limit. TouchDesigner only publishes a fresh pose when the input and pose frame numbers match.

## Windows Installer

[First hosted run](https://github.com/cobanov/ps-move/actions/runs/53168925049) passed on a disposable Windows runner. It installed 0.1.2, checked its files and SDK, uninstalled it, installed 0.1.0, upgraded to 0.1.2, restored 0.1.0 and uninstalled it. The executable hashes identified each version. The idle preference survived the sequence.

[Second hosted run](https://github.com/cobanov/ps-move/actions/runs/53170473974) passed on [1375e4b](https://github.com/cobanov/ps-move/commit/1375e4be9af12c50c6a7d1c8e593996707deca80) with the notices included. It repeated the full sequence, restricted the installed process to Windows system directories on PATH and checked both the preference and a file retention sentinel in Downloads. This verifies retention of an existing file. The Edge test below covers actual drawing data. The macOS job was skipped by design.

[Windows regression on the combined branch](https://github.com/cobanov/ps-move/actions/runs/53174782364/job/164664792237) passed on [4f4b3b5](https://github.com/cobanov/ps-move/commit/4f4b3b539d729bf7a4eda3b94d0bd60923ff6ddc). All 14 Rust tests passed after the shared connection verification changes. The 13 files in the camera-free MSI matched the portable folder and ZIP. The runner repeated the install, upgrade, rollback, retention and uninstall checks. No package was published.

The [installer script](../../scripts/validation/windows_installer.ps1) requires a disposable GitHub-hosted runner. Only 0.1.2 runs with `--check-package`. It checks embedded assets, verifies the SDK digest, loads its DLL and resolves the required exports. It exits before opening any device, rendering a window, reading a profile or binding a port. The older app never launches. The runner already has developer tools and system runtimes. A fresh consumer Windows profile, actual WebView2 launch, hiding and restoring the window, second launch and explicit exit remain separate checks.

## Local packages

Use the folders under `artifacts/windows-x64/`. Each contains a portable folder, ZIP, MSI and `SHA256SUMS.txt`. The [payload check](../../scripts/validation/windows_payload.ps1) verified every file between the portable folder, ZIP and unsigned MSI, accounting for the single Tauri bundle marker. These SHA-256 values identify local outputs only. Another build may produce different files.

| Edition | Files | ZIP size | Camera support |
| --- | ---: | ---: | --- |
| `0.1.2-standard` | 13 | 4,641,987 bytes | No helper or libusb. Opens saved drawings. |
| `0.1.2-private-eye` | 15 | 4,747,306 bytes | Local use with the existing PS Eye setup. Do not distribute this bundle. |

```text
29bd55d27caa6e03c713ed5bfd405f9378c32a989f1837dbf254ad44a845f90e  Move-Studio-0.1.2-standard.msi
c8c9482d5caf74bbbe4d4ca0121fb14c5606e80cbcc5e09838c151d79ccd5482  Move-Studio-0.1.2-standard.zip
ebef5b5f757b5bd0fea188639d3a44b34231ee8c8f7ce4aecfc26d41ee96c44c  standard/Move Studio.exe
277bf38f21da52e60257167894f2b1781acb48c78b5c97c7d4a6148b8fa71cdb  Move-Studio-0.1.2-private-eye.msi
f494d94ef307be6119058a5db36732b07fda8b0e915694c9f27d7e10445332aa  Move-Studio-0.1.2-private-eye.zip
7750793af4b6853b522765ccc4ab01356421273afa3eb9e02df829dc6c4a5964  private-eye/Move Studio.exe
```

### Runtime and notices

- The UI uses [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution). The SDK imports MSVCP140 and VCRUNTIME140. The camera helper also imports VCRUNTIME140_1. Check the [Microsoft x64 runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170) on a fresh host. No runtime installer or driver was applied to the development PC during these checks.
- `Dependencies.json` records x86_64-pc-windows-msvc, native digests, 293 Cargo entries including build tools, React and ReactDOM 19.3.1, scheduler 0.28.0, Three.js r188, VQF 2.1.2 and PS Move API 4.0.12. [Notice generation](../../desktop/Write-Notices.ps1) assembled 200 distinct texts for standard and 202 for private-eye. Review crate-specific exceptions, attribution and corresponding source requirements before distribution. Keep the lockfile for reproduction. A fresh offline dependency resolution rejected the locked serde 1.0.229 because the registry had withdrawn that version. Review the [next release](https://github.com/serde-rs/serde/releases/tag/v1.0.230) before refreshing the lockfile.
- See [PS Move API](https://github.com/thp/psmoveapi/blob/4.0.12/README.md) and the bundled [HIDAPI licensing options](../../desktop/notices/hid-info.txt). The package includes the BSD notice, SDK, VQF, font, UI, game and project license files. The private helper uses [PS3EYEDriver](https://github.com/inspirit/PS3EYEDriver/blob/master/LICENSE) and [libusb 1.0.30](https://github.com/libusb/libusb/blob/v1.0.30/COPYING). Keep the mixed driver licensing and source obligations under review. OpenCV is a comparison tool only.
- No usable signing identity was found locally. The [packager](../../desktop/Package-Windows.ps1) can use a [Windows code-signing certificate](https://v2.tauri.app/distribute/sign/windows/) with an HTTPS timestamp service for standard builds. It checks signer identity, signature status and timestamp presence. This path still requires a real signing test. Neither build is signed. No release, auto-update, installer upload or deployment was performed.

## Offline checks

| Area | Evidence |
| --- | --- |
| Rust | Formatting, Clippy with warnings denied and 14 tests passed, including enclosing-circle and independent-mask checks. |
| UI and browser | The desktop and website built. Four Node tests, the display-loss checks and Neon Hat checks passed. Disconnected Edge rendered both controller panels and six graphs at 1320 × 910, 980 × 720 and 760 × 560. Three.js produced a bundle-size warning. |
| Air Paint | The local Edge check opened a previous two-hand painting, compared exported JSON after navigation and suspension and decoded the 760 × 504 PNG. New physical strokes and the installed WebView2 download path remain untested. |
| TouchDesigner and OSC | All 16 Python tests passed, including expiration and mismatched frame rejection. Python and Rust encoded 46,301 equivalent bundles byte for byte from retained fields, including 15,334 and 2,726 poses. The previous capture omitted some fields. Live UDP delivery and TouchDesigner cooking remain unverified on this build. |

### Two-device report timing

[Interval analysis](../../scripts/validation/report_intervals.py) used an earlier 65-second SDK capture with the camera and UI absent. Device indexes indicate capture order. They do not identify specific physical wands.

| Index | Reports | Hz | Median | p95 | Longest | Repeats | Sequence jumps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 5,701 | 87.70 | 10.80 ms | 18.32 ms | 24.87 ms | 0 | 15 |
| 1 | 5,271 | 81.08 | 10.97 ms | 21.54 ms | 66.95 ms | 0 | 374 |

The other device delivered at least one report during 354 of the 374 gaps and 11 of the 15 gaps, respectively. The short sequence counter wraps. A jump alone cannot establish a precise loss count or its cause. Repeat with both devices charged, change connection order and compare each device alone before drawing conclusions.

### Browser filter decision

The [WASI replay](../../scripts/validation/compare_wasm.mjs) compared the browser filter and shared Rust/VQF module against the previous Python VQF reference. It used two calibrated half-samples per report and a two-second warm-up. The [build script](../../scripts/validation/build_wasm.ps1) used [wasm32-wasip1](https://doc.rust-lang.org/rustc/platform-support/wasm32-wasip1.html) and a [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) sysroot. Node loaded the 79,666-byte module.

| Index | Reports compared | JS p95 | JS after centering p95 | WASM p95 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 5,516 | 15.750° | 13.054° | 0.00000171° |
| 1 | 5,106 | 8.848° | 3.882° | 0° |

Maximum WASM difference was below 0.00000242°. These angles measure agreement between filters and cannot establish absolute physical accuracy. Prefer the shared core for consistent orientation. Leave browser WebHID on its existing JavaScript path until raw reports, calibration, browser loading and latency can be checked on both controllers.

### Optical comparison

[Replay](../../scripts/validation/compare_optical.py) used 450 frames at 30 fps from an existing mirrored preview, resized to 640 × 480 in memory. Compression and tracking overlays remain in these frames. The old OpenCV reference and the new Rust detector agreed on all 900 visibility decisions, with 379 shared cyan detections and 150 shared pink detections. The p95 differences in centre and diameter rounded to 0.00 px. Relative depth difference was 0.01% at p95 for both. Actual lens distance was unknown.

On the production replay path the Rust median and p95 were 1.009 and 1.136 ms. Python/OpenCV measured 1.201 and 1.511 ms. These figures exclude video decoding, transport and display.

A separate local experiment linked a Rust test executable through a C ABI to [OpenCV 5.1.0 for Windows x64](https://github.com/opencv/opencv/releases/tag/5.1.0). The MSVC build used a single OpenCV thread and the same Rust ranking and smoothing logic. Two alternating runs per path on the same clip gave the same visibility counts.

| Isolated build | Median detector time | p95 | Process CPU per frame including pipe and JSON work |
| --- | ---: | ---: | ---: |
| Rust | 1.70–1.73 ms | 1.94–1.97 ms | 1.84–2.01 ms |
| Rust calling OpenCV | 2.46–2.58 ms | 2.95–3.01 ms | 2.67–2.99 ms |

The OpenCV build needed an extra 83,343,360-byte runtime DLL. These are measurements on one machine with a particular prebuilt library. Keep the Rust detector and the existing C++ camera helper. Compare real depth against measured distances before making an accuracy claim.

## Repeating the checks

From the repository root on Windows with the [desktop toolchain](../../desktop/README.md) prepared, use PowerShell 7. Keep device records and paths outside the checkout. Point `$capture` at a real two-half IMU recording, `$reference` at a new local CSV path, `$clip` at a local 640 × 480 mirrored preview recording and `$sysroot` at the extracted WASI SDK 35 sysroot. The Python environment here is for offline validation only.

```powershell
cargo test --manifest-path desktop/Cargo.toml --workspace --locked
python -B -m unittest discover -s tests
node --test desktop/frontend/test/offline.mjs
node tests/test-preview.mjs
node tests/games.mjs

python -B scripts/validation/report_intervals.py $capture
python -B scripts/validation/replay_imu.py $capture $reference
./scripts/validation/build_wasm.ps1 -Sysroot $sysroot
node scripts/validation/compare_wasm.mjs $capture $reference

cargo build --manifest-path desktop/Cargo.toml --release --locked -p move-device --example compare_optical
python -B scripts/validation/compare_optical.py $clip --frames 450
```

Use `--raw` for an unmirrored camera recording or `--crop x y width height` to isolate a 4∶3 preview. These steps reproduce the production detector comparison against Python/OpenCV. The separate C ABI timing experiment was a local dependency evaluation. Its library and test executables are excluded from both products.

## Hardware acceptance still open

1. **BT-01, BT-02 and IO-01** — On an isolated host, pair one target over USB, verify sustained wireless reports and test five reconnects and wake. Check stable slots, both triggers, simultaneous buttons, LED and vibration. Preserve unrelated devices.
2. **IMU-01 and PWR-01** — Check slow motion, drift, vibration, both centering modes, idle light, table taps and pickup. The idle mode leaves Bluetooth streaming. No current draw was measured.
3. **WEB-01, CAM-01 and ART-01** — Verify browser access with Studio closed and then open, including output permission. Check PS Eye at 50, 75 and 100 cm, occlusion, reacquisition and two-handed painting.
4. **OSC-01** — Use a single TouchDesigner receiver. Check both trigger channels and stale invalidation. Hide Studio, run [the observer](../../scripts/validation/observe_touchdesigner.ps1) for an hour and inspect memory. It samples both frame counts, process health and UDP ownership without binding the port. Confirm actual receiver channels inside TouchDesigner separately.
5. **PKG-01** — Finish consumer Windows UI, exit and runtime checks. Check signatures on a signed build before a limited beta. Keep macOS validation on its own track.

See [the plan](../../plan.md), [0.1.1 offline checks](windows-0.1.1.md) and [0.1.0 hardware observations](windows-native-preview.md).
