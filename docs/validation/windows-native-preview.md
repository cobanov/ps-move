# Move Studio 0.1.0 · Windows x64 local preview

This is a development build. It does not replace the public source download. Direct macOS ZCM1 pairing and a signed macOS package are pending [hardware validation](macos-zcm1.md).

## Run and recover

1. Quit the old bridge with **Stop bridge**. Close any WebHID session that has the wands open. Launch the desktop application. A second launch brings its window forward.
2. If already paired, unplug USB, tap PS and look for live Hz. If needed, connect exactly one ZCM1 over Mini-USB and choose **USB kolunu eşleştir** from the tray. Confirming changes the wand’s stored host. A return to another computer can require pairing again. The new pairing path is experimental. It does not change drivers, remove existing devices or edit the Bluetooth registry.
3. Use **Recenter** for heading and **Full** for the complete pose. Idle light saves LED power while connected. For Air Paint, enable PS Eye and show both lit spheres. The camera is optional for other motion input.
4. Closing the window hides it. **Çıkış** in the tray releases the devices and local server. To roll back, quit the preview, remove the MSI via Windows Settings if installed, and run the original Start.cmd. Keep the previous profile until the migration is verified.

Profiles live in `%APPDATA%\dev.cobanov.movestudio`. Use `move-probe import <legacy-folder>` before first launch to copy an existing profile into an empty destination. The SDK keeps calibration in its own application-data directory. No personal settings are packaged.

## Measurements on 1 January 2027

These measurements precede the request to skip further tests. They apply to the development versions used for each run. The MSI has not been installed or acceptance-tested.

| Source | Move 01 | Move 02 |
| --- | ---: | ---: |
| Python OSC, both active, PS Eye off, 62 s | 5,425 at 87.52 Hz | 5,156 at 83.15 Hz |
| Median / p95 spacing | 10.52 / 18.36 ms | 11.23 / 20.82 ms |
| OSC frame gaps | 0 | 0 |
| Direct Rust poll, 65 s, SDK indices 0 and 1 | 5,701 at 87.70 Hz | 5,271 at 81.08 Hz |
| Four-bit sequence jumps / repeats | 15 / 0 | 374 / 0 |
| Replay frames after two-second warmup | 5,516 | 5,106 |

The camera-off bridge used 9.96% of one logical core and ended at 69.50 MiB working set. See [camera-on and one-wand results](windows-zcm1.md). SDK enumeration indices in the direct capture are session-local. A sequence jump is an observed discontinuity. Neither its cause nor the exact number of lost packets is established. Investigate the higher second-device count before a performance claim.

The Rust VQF wrapper and Python VQF 2.1.2 processed the same 10,972 two-half reports. Normalized angular error at p95 and maximum was 0.0000000° at the comparison precision for both devices. No physical angle ground truth was used. Run `cargo run -p move-motion --example compare -- capture.imu.csv python-reference.csv` from desktop after creating the files per the [probe guide](../../desktop/README.md).

With two Bluetooth controllers, the native server exposed state, updates and camera command acknowledgements to the old Python client. The optimized camera loop reached approximately 60 fps. In a run with 6,852 matched frames the OSC bundles were byte-identical to the Python encoder. These frames contained no valid optical positions. The [comparison tool](../../scripts/validation/check_live_osc.py) requires exclusive use of UDP 9000. Stop other receivers first.

## Packaging and limits

| Component | Version or source | Distribution status |
| --- | --- | --- |
| PS Move API | 4.0.12 MSVC x64 | SDK COPYING included. Verify optional dependency terms before public redistribution. |
| VQF | 2.1.2, double precision C++ | MIT source and license in desktop/crates/move-motion/vendor/vqf |
| Windows HID / Bluetooth | hidapi 2.6.7 Windows native, windows-sys | Local target only. No third-party Bluetooth stack. |
| Runtime | Tauri 2.13.1, WebView2, React, TypeScript, Three.js | Windows WebView2 is required. Setup may require a network connection. |
| Native transport | Axum 0.8.9, Tokio, UDP | Localhost only. No cloud account. |
| PS Eye | Optional local PS3EYEDriver helper and libusb, jpeg-encoder 0.6.1 | Private build only. Verify distribution rights and notices before release. Generic packaging omits the helper. |
| Optical processing | Rust HSV segmentation and connected components | Does not require the Python OpenCV package. Benchmark against the existing OpenCV implementation before declaring parity. |

Open work includes physical pairing and reconnect cycles, macOS USB and Bluetooth, output confirmation, WebHID coexistence and output, paired optical positions at measured distances, Air Paint import/export, TouchDesigner soak, clean install and rollback, licensing review, signatures and notarization. Keep automatic updates off and the public link unchanged. The current release channel has no signing credentials in this repository.
