# Move Studio 0.1.2 · Apple Silicon preview

1 January 2027 · macOS 27.0.1 (26A434) · arm64 · Rust 1.99.1 · Node 26.13.0

**Status** — Both local packages passed offline checks on a Mac mini. Direct wireless use of a PS3 ZCM1 remains experimental. This session left the controller targets and Bluetooth services untouched. No sensor input was fabricated.

[Build instructions](../../desktop/README.md#apple-silicon-preview) · [USB procedure and compatibility log](macos-zcm1.md) · [Windows baseline](windows-0.1.2.md)

## Native application

- The prebuilt macOS library in [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) was x86_64. The [upstream CMake configuration](https://github.com/thp/psmoveapi/blob/4.0.12/cmake/common.cmake#L33) also forced Intel even with an arm64 command-line flag. [Preparation](../../desktop/Prepare-macOS.sh) pins the source revision, builds a separate arm64 copy and changes HIDAPI open and close to non-exclusive access. It does not install a system service or driver.
- The SDK digest is calculated during the Rust build. The bundled app loads the corresponding library from `Contents/Frameworks`. The Rust bridge owns the controller handles and shares VQF, WebSocket, OSC, optical processing and power management with Windows. The Apple platform code handles the menu bar, Dock reopen and setup prompt. No Python runtime is included.
- [USB setup](../../desktop/src-tauri/src/macos_pair.m) matches a single Sony `054c:03d5` device on USB. It reads the 16-byte feature report, checks the default Mac radio and asks before writing a new host. It repeats the device and host checks after consent, writes report 0x05 only for a different target and reads report 0x04 back. It leaves system pairing decisions to macOS. Neither this flow nor its prompts were exercised on a wand.
- [Stream verification](../../desktop/crates/move-device/src/verification.rs) compares the target identity with the live bridge session for 12 continuous seconds within a 35-second window. Seeing another wand cannot satisfy this check. See [upstream issue 457](https://github.com/thp/psmoveapi/issues/457) and the [manual pairing report](https://github.com/thp/psmoveapi/pull/527). A ZCM2 result cannot establish ZCM1 support.
- The optional local build packages a separate camera process and its own [libusb 1.0.30](https://github.com/libusb/libusb/releases/tag/v1.0.30). The system bottle required macOS 27, so the final build uses a pinned source archive. The arm64 executables and libraries all report a minimum target of 13.0. Only 27.0.1 was used for the tests. Keep the camera variant private pending [driver licensing review](https://github.com/inspirit/PS3EYEDriver/blob/b31402953d7d7b0c24b05c79b9c5933fce2b4773/LICENSE).

## Results

| Check | Outcome |
| --- | --- |
| Rust | Clippy with warnings denied and all 14 workspace tests passed on arm64 and Windows x64. |
| Offline SDK | The probe verified version, digest and symbols. The application check exited with 2 for an absent or empty SDK and 0 for the expected library. No hardware was opened. |
| UI | TypeScript and Vite built. Headless WebKit showed the Mac setup guidance, two panels and six graphs at 1320 × 910, 980 × 720 and 760 × 560. Settings opened and closed. WebSocket access was intercepted before navigation. |
| Air Paint | A previously saved two-hand drawing survived suspension, reopening and tab changes. Every exported hand matched the source. WebKit decoded a 760 × 505 PNG. The temporary input was removed from the Mac after the check. |
| Browser and SDK | Four Node tests, preview continuity and Neon Hat checks passed. No WebHID permissions were requested. |
| Windows regression | The Edge checks passed with the same drawing and a 760 × 504 PNG. All 16 Python tests passed. The [Windows report](windows-0.1.2.md#windows-installer) lists the installer runs for each revision. |
| Distribution | The [validator](../../scripts/validation/macos_package.sh) checked both app bundles, both extracted ZIPs and both read-only mounted DMGs. Architecture, minimum target, system and packaged library paths, local signatures, executable, privacy strings, bundled assets and SDK exports passed. The disk images were detached. All four SHA-256 values were verified again after transfer to the Windows workspace. |
| Automation | The [desktop workflow](../../.github/workflows/desktop.yml) checks both platforms on the [combined validation branch](https://github.com/cobanov/ps-move/tree/validation/macos-0.1.2). The [Windows job](https://github.com/cobanov/ps-move/actions/runs/53174782364/job/164664792237) passed. See the [hosted macOS job](https://github.com/cobanov/ps-move/actions/runs/53174782364/job/164664792543) for its independent result. |

A fresh checkout of [4f4b3b5](https://github.com/cobanov/ps-move/commit/4f4b3b539d729bf7a4eda3b94d0bd60923ff6ddc) on the Mac mini reproduced the standard build with Node 26.13.0. The USB probe compiled without running. The package validator, ZIP and DMG checksums, formatting, Clippy, 14 Rust tests, four Node tests, WebKit dashboard and Neon Hat checks all passed. This run used no controllers, camera or private drawing. The hashes below identify the original local builds.

### Local file identities

```text
18f931302bd129998a6ae14d2d2b3b11cf76427f7734260b01357e113a374e2e  Move-Studio-0.1.2-macos-arm64-standard.zip
0f0509a77d4c0dbf6244fae2503216a694e91b200ee761041ef55694de231d24  Move-Studio-0.1.2-macos-arm64-standard.dmg
1c9f0f0715854c3a03556caf2c10f2eaae5939644a42a4aea4438644435010ab  Move-Studio-0.1.2-macos-arm64-private-eye.zip
00963b0e70a6a7a84b505f509a7f6287e8c8ecd47f2eeb6cc55d25347295ac52  Move-Studio-0.1.2-macos-arm64-private-eye.dmg
```

These local builds use ad hoc signatures. No Developer ID Application identity was available. The [package script](../../desktop/Package-macOS.sh) does not request a signing identity or submit anything to Apple. Distribution requires [Developer ID signing and notarization](https://v2.tauri.app/distribute/sign/macos/). Sign native libraries before compiling their digests into the application. Review dependency notices and confirm first launch on a fresh user profile with normal system security enabled. No public release was made.

## Remaining acceptance work

1. Check normal native window startup, permissions, menu bar, Dock, login preference, second launch, suspension, quitting and downloads in the installed WebView. The offline entry point bypasses normal startup.
2. Start with the [read-only USB procedure](macos-zcm1.md). Select only one controller for a host change. Leave the other paired with Windows. Stop at a PIN request or rejection.
3. If wireless input starts, verify the selected device, power cycle, sleep, reboot and reconnect. Test inputs, vibration, lights, drift, centering, idle wake and two simultaneous streams. Check browser coexistence separately.
4. Check live PS Eye access, exposure, calibration, occlusion and two-hand painting. Check TouchDesigner trigger channels and sustained OSC reception. Return the selected controller to its intended host and verify reconnection.
