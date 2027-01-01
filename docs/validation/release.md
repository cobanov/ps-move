# Move Studio 0.1.2 · release preparation

The [combined branch](https://github.com/cobanov/ps-move/tree/validation/macos-0.1.2) is for validation. The public source ZIP points to the previous Windows installation.

## Browser motion

Open `/play/?motion=wasm` to try the shared Rust/VQF filter. The normal route uses JavaScript. The page shows the active engine for each hand. WebHID permission still requires the connection button. Studio continues to use the native bridge.

Each hand has an isolated WASI reactor. It receives two samples per report, using approximate raw ZCM1 scale and an initial gyro bias estimate. A gap over 250 ms resets the session. A load or runtime failure falls back to JavaScript. The game policy permits WASM compilation and keeps network connections disabled.

Rebuild with LLVM, Rust's `wasm32-wasip1` target and the [WASI SDK 35 sysroot](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35).

```powershell
./scripts/validation/build_wasm.ps1 -Sysroot $sysroot -Browser
npm.cmd ci --prefix website
npm.cmd run build --prefix website
node --test tests/motion-wasm.mjs
python scripts/validation/browser_motion.py
node scripts/validation/compare_wasm.mjs $recording $reference
```

The Edge check uses Playwright. The comparison uses a real two-half-sample recording and its Python VQF reference. Calibrated replay cannot establish accuracy on raw WebHID inputs. Check raw scale, axis signs, recenter, independent hands and reconnects before changing the default.

## Package inventory

| Component | Windows x64 | Apple Silicon | Notices |
| --- | --- | --- | --- |
| PS Move API 4.0.12 | Pinned MSVC DLL | Native build from d972109 | [COPYING](https://github.com/thp/psmoveapi/blob/4.0.12/COPYING), shipped with both builds |
| HIDAPI 38681c7 | SDK | SDK with non-exclusive opens | BSD option in Windows notices and Mac resources |
| VQF 2.1.2 | Bundled | Bundled | [MIT](../../desktop/crates/move-motion/vendor/vqf/LICENSE.txt) |
| Rust, Tauri, React, Three.js, fonts | Dependencies.json and notices | ThirdParty-Notices.txt and adjacent licenses | Both packages enumerate the locked crates and their sources |
| WebView | WebView2 runtime | System WKWebView | Review [WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) |
| PS3EYEDriver | Private helper | Private helper | [Mixed license notice](https://github.com/inspirit/PS3EYEDriver/blob/b31402953d7d7b0c24b05c79b9c5933fce2b4773/LICENSE). Keep local pending review. |
| libusb | 1.0.30.12037 | 1.0.30 | Private helper only, [LGPL notice](../../desktop/notices/libusb.txt) |
| Python, pip and OpenCV | Excluded | Excluded | Used in legacy software, tools or comparison runs |
| WASI SDK 35 | Browser only | Browser only | [Motion notices](../../website/public/play/MOTION-NOTICES.txt) |

## Signed standard builds

Start from the same release commit and the [build prerequisites](../../desktop/README.md). Run `npm ci --prefix frontend` in `desktop/`.

Windows needs a current code-signing certificate in the user's personal store and an HTTPS timestamp endpoint. The packager checks the signature, identity and timestamp on both the MSI and portable executable.

```powershell
./Package-Windows.ps1 -CertificateThumbprint $thumbprint -TimestampUrl $timestamp
../scripts/validation/windows_payload.ps1 -Directory ../artifacts/windows-x64/0.1.2-standard
```

On macOS set `MOVE_MAC_IDENTITY` to the Developer ID Application fingerprint and `MOVE_NOTARY_PROFILE` to the name of an existing notarytool Keychain profile. Only `bash Package-macOS.sh --notarize` sends standard builds to Apple. The script signs the SDK before Rust embeds its digest, signs the app with hardened runtime, submits a ZIP, staples the app and builds the final ZIP and DMG. It separately signs, submits and staples the DMG. Confirm both receipts report acceptance. See [Apple's workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow).

## Before publishing

1. Check the installed app on fresh Windows and Mac accounts. Verify startup, second launch, hide and restore, login preference, exit, downloads, offline relaunch, upgrade and rollback. Hosted checks cannot confirm manual tray and Dock behavior on a consumer account.
2. Follow the [hardware plan](../../plan.md#kabul-testleri) last. Start with a read-only [Mac USB check](macos-zcm1.md) and keep one controller paired to Windows until reconnection is known.
3. Review the final license inventory and corresponding source requirements. Include only the standard MSI, Windows ZIP, notarized arm64 DMG, stapled Mac app ZIP and their checksums in the beta. Exclude internal receipts, recordings and private variants. Verify the downloads before updating the website.
