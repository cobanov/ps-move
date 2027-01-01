# Move Studio · desktop

[Release checklist and signing](../docs/validation/release.md) · [Browser WASM beta](../docs/validation/release.md#browser-motion)

## Apple Silicon preview

The native Mac app includes the Rust device bridge, motion filter, OSC, dashboard, Air Paint and Neon Hat. It is a local experimental build. See the [macOS report](../docs/validation/macos-0.1.2.md) for evidence and limits. Windows and macOS use the same sensor and OSC code. Pairing is specific to each platform.

Build on an Apple Silicon Mac with Xcode and command-line tools, CMake, Git, stable Rust, Node and npm. Run from `desktop/`. These commands do not start device discovery.

```sh
npm ci --prefix frontend
bash Package-macOS.sh
```

Use `bash Package-macOS.sh --private-eye` instead to make both editions. The private option also compiles the PS Eye helper and libusb. Keep it local. No driver installation or Homebrew runtime is required by the packaged app. Look under `artifacts/macos-arm64/` for a new directory containing the app, DMG, ZIP and SHA-256 list. The local signature does not establish publisher identity. Leave Gatekeeper enabled.

For an offline SDK linkage check, prepare the native libraries first, then run the following from `desktop/`.

```sh
cargo build --locked --release -p move-device --bin move-probe
cp vendor/macos/libpsmoveapi.dylib target/release/
target/release/move-probe check
```

During a hardware session use the [USB read-only check](../docs/validation/macos-zcm1.md) before changing hosts. The menu bar item **USB bağlantısını ayarla…** requires one ZCM1 on USB. **Vazgeç** keeps its target. Choosing **Bu Mac’i kullan** can require re-pairing with the previous host. A target readback is only the USB step. Disconnect USB, press PS and approve any macOS connection prompt for the expected controller. Stop at a PIN request or rejection. Studio waits for 12 seconds of continuous Bluetooth input from the selected wand. Wireless compatibility remains unverified.

Closing the window hides it. Use the Dock or menu bar to reopen it and **Çıkış** to quit. Preferences and calibration live under `~/Library/Application Support/dev.cobanov.movestudio/`. Export artwork before quitting.

## Windows preview 0.1.2

The Tauri shell serves the React launcher, the React and TypeScript instrument panel, Air Paint and Neon Hat from one native process. Open **Kol bağla** for setup. The tray menu handles USB pairing, optional startup and **Çıkış**. Closing the window keeps the bridge running. See the [earlier hardware observations](../docs/validation/windows-native-preview.md) and the [0.1.2 checks](../docs/validation/windows-0.1.2.md).

Build from this directory on Windows x64 with MSVC, stable Rust, Node 24 and WebView2. Use the default preparation for a camera-free build. Use `-WithLocalEye` only for a private build with the existing camera helper in vendor. The [Windows packaging script](Package-Windows.ps1) writes an MSI, portable folder, ZIP and SHA-256 digests to `artifacts/windows-x64/0.1.2-standard` or `0.1.2-private-eye`. Use the second package locally with the existing PS Eye setup.

```powershell
npm.cmd ci --prefix frontend
.\Package-Windows.ps1
```

Quit the previous instance from the tray before switching binaries. Open **Ayarlar** to set a local OSC port or import the original `.slots.json`, `.idle.json` and `.eye.calibration`. Turn the camera off first. Multi-select the files and click **Yedekle ve aktar**. Old values are backed up in `%APPDATA%\dev.cobanov.movestudio\before-import-*`. To restore, select files from the backup using the same dialog. The original source folder and pairing are untouched.

The GUI streams on one local WebSocket. Neon Hat can use the same server, so the game has no need to reopen the wands. The local UI is embedded. A browser running the public build follows the WebHID permission flow separately. **Çıkış** releases the desktop session. Close the WebHID connection before restarting Studio if Windows reports a conflict.

`Move Studio.exe --check-package` checks the compiled assets, verifies the SDK hash and resolves the required DLL exports. It exits without opening the camera or Bluetooth. The standard package accepts optional `-CertificateThumbprint` and `-TimestampUrl` parameters. Only use your own Windows code signing certificate and approved timestamp service. The private camera bundle remains excluded from signing. See [the release record](../docs/validation/windows-0.1.2.md).

To run the native server without the shell, use `cargo run --locked -- serve`. The default CLI command is passive. WebSocket and OSC clients can share the native service. Use the [TypeScript SDK](../sdk/typescript/index.ts) from a same-origin local page. The direct WebHID output helper requires user-granted access and a matching HID report descriptor.

## Device probe

A developer CLI for the migration from the [existing desktop](../README.md). The installed Studio, browser game, OSC routes and pairing records stay in place. The Rust CLI does not embed Python. Only the explicit serve command starts the bridge.

## Read an existing Studio

Run in `desktop/` with stable Rust. The default command reads the local Studio once, waits one second and reads again. It reports the model, slot, transport, trigger and pressed buttons from the second snapshot. The rate comes from advancing frame counters and timestamps within the same session. A missing or changed session stays in the waiting state. USB is preview only.

```powershell
cargo run --locked -- bridge
cargo test --locked
cargo clippy --all-targets --locked -- -D warnings
```

## Direct Windows x64 check

The first native implementation targets Bluetooth ZCM1. Obtain the SDK using the repository setup or the following PowerShell commands in `desktop/`. Use a clean vendor directory. The binary is excluded from Git. [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) supplies the ABI and license text in `COPYING`. Retain its notices and review the bundled dependencies before distribution.

```powershell
$sdk = 'psmoveapi-4.0.12-windows-msvc2017-x64'
$archive = Join-Path $env:TEMP "$sdk.zip"
Invoke-WebRequest "https://github.com/thp/psmoveapi/releases/download/4.0.12/$sdk.zip" -OutFile $archive
if ((Get-FileHash $archive).Hash -ne '78993822fe76a3f102ca24a66c19c51637e398549081ea6fecc9d6b2c3399236') {
    throw 'Unexpected SDK archive digest'
}
Expand-Archive -LiteralPath $archive -DestinationPath "../vendor/$sdk"
cargo run --locked -- check
```

`check` verifies the DLL digest, loads its symbols and initializes local-only access without enumerating devices. The developer binary resolves `vendor/` relative to the source tree at build time. Use `read` only after closing Studio and any browser tab using WebHID. The probe reserves loopback port 8765 to avoid opening the same hardware alongside the default bridge. It cannot detect a custom port or WebHID access.

```powershell
cargo run --locked -- read 10
```

Direct mode reports a per-run SDK enumeration index. These indices can change between runs and are independent of the persistent Studio slots. A USB device is identified and released. The native path does not change pairing, LEDs, rumble or calibration. Sequence jumps and repeats use the four-bit report counter and cannot establish an exact count of lost packets. Device output, hotplug and persistent native slot mapping remain future work.

## Capture both IMU samples

Choose a new private absolute path outside the repository. Each row contains the per-run device index, relative poll time in nanoseconds, sequence, button mask, trigger and both calibrated accelerometer and gyro triples, older half first. Before using a capture, check for a successful exit and fresh reports for each expected device. Discard incomplete files. Never publish raw captures.

```powershell
$file = Join-Path $env:TEMP ("move-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".imu.csv")
cargo run --locked -- read 62 $file
if ($LASTEXITCODE) { throw "Capture failed" }
# Optional offline reference only, using the existing Python/VQF environment
& ..\.venv\Scripts\python.exe -B ..\scripts\validation\replay_imu.py $file "$file.quat.csv"
```

The Python reference uses an independent tracker per device and writes WXYZ quaternions. It rejects missing halves. The [OSC baseline](../docs/validation/windows-zcm1.md) measures the bridge at its output and cannot provide the original two-sample input. [macOS testing](../docs/validation/macos-zcm1.md) remains separate.
