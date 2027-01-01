# Move Studio 0.1.2 · combined preview

1 January 2027 · [application source](https://github.com/cobanov/ps-move/commit/73ca7d118084afd65ec7f83cee44ac8daa206f4c) · [Xcode 16 packaging correction](https://github.com/cobanov/ps-move/commit/627a77f93fc4f86b84c73c7e116f6be51af5aee2) · [release procedure](release.md)

## Software checks

| Environment | Result |
| --- | --- |
| Windows x64 | Clippy and all 14 Rust tests passed. The standard and private MSI payloads matched their portable folders and ZIPs after accounting for Tauri's bundle marker. The standard package contained 13 files and the camera edition 15. |
| Apple Silicon | All 14 Rust tests and Clippy passed. Both DMGs and both ZIPs passed the bundle validator, local signature, SDK and checksum checks. A separate copy of the standard app ran under an empty application home. The dashboard loaded, AppKit reported launch complete and a second invocation returned to the original process. Dashboard shutdown exited with code 0. This used the existing macOS login. |
| Input and drawing | Six Node tests passed on Windows with a previous private drawing, plus 16 Python regressions. Edge preserved both hands on export and decoded the PNG. Three dashboard widths passed in Edge and WebKit. |
| Web game | Edge loaded the default route and opt-in WASM route under the website CSP. Blocking the WASM module produced a visible JS fallback. The game and preview checks passed. With the site served on loopback in headless Edge using SwiftShader, the median time from navigation to the default mode link was 57 ms. For the optional mode, the median time to the WASM ready label was 220 ms. Each measurement used five fresh browser contexts. These are different readiness events measured locally. They do not measure motion latency or internet loading time. |
| Motion | Browser adapter output stayed within 0.0001° of the directly loaded WASI module on previously recorded calibrated data. The comparison with the Python reference covered 5,516 and 5,106 post-warmup reports. Maximum angular difference was below 0.00000242°. These figures measure software agreement only. |
| Dependencies | The locked serde, serde_core and serde_derive versions moved to 1.0.230. The Windows inventory included 293 crates, with 200 distinct notice texts for standard and 202 for private. The Mac inventory included 292 crates with 201 notice texts. |
| Signing | Both packaging commands rejected signing without an identity. The Windows builds are unsigned. The Mac builds use ad hoc signatures. No notarization was submitted. |

## Hosted checks

Both jobs passed in the [combined workflow on 73ca7d1](https://github.com/cobanov/ps-move/actions/runs/53179586403).

[Windows x64 on 73ca7d1](https://github.com/cobanov/ps-move/actions/runs/53179586403/job/164680009879) passed. Two earlier runs exposed an exit on immediate close. Registering the main window close handler before showing the window fixed it. The installed Tauri window hid, the bridge still answered requests, launching a second time restored the original window and shutdown exited cleanly. The MSI upgrade, rollback, retention and removal sequence also passed.

[Apple Silicon on 627a77f](https://github.com/cobanov/ps-move/actions/runs/53178332026/job/164676050264) passed after placing the binary before the architecture flag for Xcode 16. The runner built a standard app, checked both archives, ran 14 Rust tests, opened a copy of the app, checked a second launch and clean exit, and exercised three WebKit dashboard widths. The Windows job on that earlier commit is superseded by the fix above.

[Apple Silicon on 73ca7d1](https://github.com/cobanov/ps-move/actions/runs/53179586403/job/164686108887) passed after a capacity-related cancellation and a retry of the Mac job alone. It confirmed the change to window initialization with the same packaging, startup, second launch, shutdown and WebKit checks. These checks do not cover tray or Dock menu clicks, login launch or a fresh consumer OS account.

## Device acceptance

Physical acceptance is deferred. The new Windows candidate has not taken over the existing session. The Mac launch used an empty device list. No claims about raw WebHID accuracy, new pairing, camera tracking, browser coexistence, controller outputs or sustained TouchDesigner input follow from these runs.

No private drawings, device addresses or binary packages are included in this report. The previous build reports for [Windows](windows-0.1.2.md) and [Mac](macos-0.1.2.md) retain their original file identities. Use the SHA256SUMS.txt beside each new build for its checksums.
