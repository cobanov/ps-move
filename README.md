<div align="center">

# Move Studio

**Apple Silicon preview 0.1.2** · [Build the Mac app](desktop/README.md#apple-silicon-preview) or read the [macOS test report](docs/validation/macos-0.1.2.md). The local build runs without Python. ZCM1 pairing on recent macOS versions is experimental. Keep one controller paired with its current host until wireless input has been verified.

**Windows preview 0.1.2** · The [Rust and Tauri desktop](desktop/README.md) runs without Python on Windows x64. [Earlier hardware observations](docs/validation/windows-native-preview.md) cover 0.1.0. The source install below remains the published version. See [0.1.2 compatibility and packaging](docs/validation/windows-0.1.2.md) for the local preview. In **Ayarlar**, select original profile files to import or set the destination OSC port.

**Paint in 3D, play with two blades and send motion to TouchDesigner with your PS3 Move controllers.**

[![Download ZIP](https://img.shields.io/badge/Download-ZIP-58ddcc)](https://github.com/cobanov/ps-move/archive/refs/heads/main.zip)
![Windows 11 x64](https://img.shields.io/badge/Windows_11-x64-3577ce)
![Python 3.12](https://img.shields.io/badge/Python-3.12-ffcf57?logo=python&logoColor=white)
[![MIT license](https://img.shields.io/badge/License-MIT-e65894)](LICENSE)

[**Install**](#install) · [Watch the demo](https://psmove.cobanov.dev/#inside) · [Play Neon Hat](https://psmove.cobanov.dev/play/) · [Controls](#controls) · [Tools](#tools) · [Türkçe](docs/README.tr.md)

<a href="https://psmove.cobanov.dev/#inside"><img src="docs/tracking.gif" alt="Two recorded Move controller paths alongside the corresponding accelerometer and gyroscope graphs" width="820"></a>

</div>

One Bluetooth controller is enough to get started. Turn your wrist to rotate the 3D model, squeeze the trigger to see its pressure, then pick a colour for the sphere. Add a PlayStation Eye to track where your hands move in space.

**Already paired with Windows?** [Play Neon Hat in Chrome or Edge](https://psmove.cobanov.dev/play/) without installing Move Studio. Unplug USB, tap PS, click **Kol bağla** and choose the controller. Hold it still for one second. Repeat with **İkinci kolu bağla** for a second blade.

## Install

Tested on Windows 11 Pro x64 with Intel Wireless Bluetooth, two first-generation **ZCM1** controllers and a PS3 Eye. Other controller revisions and Bluetooth adapters are unverified.

1. [Download the ZIP](https://github.com/cobanov/ps-move/archive/refs/heads/main.zip) and extract it to a writable folder. Install [Python 3.12 x64](https://www.python.org/downloads/windows/) with the Windows launcher.
2. Double-click `Setup.cmd` in the project folder and wait for setup to finish.
3. Connect **one charged controller** with a Mini-USB **data** cable. Right-click `scripts\Pair.cmd` and choose **Run as administrator**. When prompted, unplug USB and tap the small PS button every couple of seconds until connected. Repeat for the second controller.
4. Double-click `Start.cmd` as your regular user. Open [Move Studio](http://127.0.0.1:8765/) if needed. Look for **Bluetooth** and a live reading in Hz. Squeeze T to check the trigger bar.

<details>
<summary>What setup and pairing change</summary>

Setup creates `.venv`, installs pinned dependencies and downloads a checksum-verified [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) build into `vendor`. It installs no drivers. You can run Studio without a separate tracking service.

[Pairing](https://psmoveapi.readthedocs.io/en/latest/pairing.html) writes the PC’s Bluetooth address to the controller. Pair it again to return to a console. The helper uses administrator access for the Move-specific Windows HID reconnect setting (`VirtuallyCabled`). It can temporarily change radio visibility and incoming connections. Check the console for the result of restoring the original settings.

</details>

## What you can do

| [Air Paint](examples/air-paint/README.md) | [Neon Hat](https://psmove.cobanov.dev/play/) |
| --- | --- |
| Draw with both hands. Each trigger controls one brush. Rotate your drawing to see the depth. | Move each wrist to steer a blade. Match the cube’s colour and cut in the arrow direction when the ring appears. |
| <img src="docs/air-paint.gif" alt="A saved drawing replayed in turquoise and pink, then rotated in 3D" width="400"> | <img src="docs/neon-hat.gif" alt="A recorded round with two blades cutting neon cubes" width="400"> |
| [Set up the camera](#add-the-camera), then run `examples\air-paint\Paint.cmd` or open `examples/air-paint/AirPaint.toe` in TouchDesigner and press F1. | Play in the browser or open **Neon Hat** in [Studio](http://127.0.0.1:8765/games/neon-hat/games.html). Choose one controller or **Çift kılıç** for both. |

## Controls

| Where | Control | Action |
| --- | --- | --- |
| Studio | **Recenter** or hold Start + Select for 0.7 s | Reset heading. Hold the wand upright with the buttons facing you. |
| Studio | **Full** | Make the current pose upright, including tilt. |
| Air Paint | Hold T | Draw with that hand. Release to end the stroke. |
| Air Paint | Square / Cross | Undo the last stroke / clear that hand’s strokes. |
| Air Paint | Triangle / Circle | Toggle orbit / save both colours as PNG and JSON to `Pictures\Move Studio`. |
| Neon Hat | MOVE | Enter preparation, then press once per hand to centre each blade. During play, recenter that hand. |
| Neon Hat | Start | Pause or resume. |
| Controller | Hold PS for about 10 s | Power off when the red light goes out. Tap PS to reconnect. |

## Tools

- **[Dashboard](http://127.0.0.1:8765/)** shows battery, buttons, trigger pressure, orientation and live accelerometer, gyroscope and magnetometer graphs. Test vibration and change sphere colours here.
- **[OSC](docs/OSC.md)** sends each controller’s data to `127.0.0.1:9000` over UDP. Try `/move/0/trigger` for the first hand or `/move/1/quat` for the second.
- **[TouchDesigner](examples/touchdesigner/touchdesigner.py)** creates a receiver in an empty network. Paste the script into a Text DAT and run it once. Close that receiver before opening Air Paint on the same port.
- **[Python](src/bridge/client.py)** reads the running bridge. Run `.venv\Scripts\python.exe -m src.bridge.client` or try this snippet from the project folder with the same interpreter.

```python
from src.bridge.client import state

for wand in state()["devices"]:
    sample = wand.get("data")
    if sample:
        print(wand["id"], sample["trigger"], sample.get("quat"))
```

For a continuous stream, use `async for` with `src.bridge.client.updates()`. Keep the dashboard, WebSocket and OSC endpoints on loopback.

## Good to know

- **USB preview** can drive the sphere and vibration. Connect over Bluetooth for live input. If the red light stays dark after unplugging, charge the controller before retrying.
- **Idle light** turns off the sphere while Bluetooth reports continue. Use **Stop bridge** to release the desktop connection.
- **Browser play** uses [WebHID](https://developer.chrome.com/docs/capabilities/hid) with your permission. The game reads the selected controller locally and estimates orientation with approximate gyro gains. First pairing still needs USB. If the picker is empty, check Windows pairing and close any app holding the device exclusively. **Bağlantıyı kes** releases the browser connection.
- **After a restart**, launch `Start.cmd` once and tap PS on each controller.

## Add the camera

Air Paint needs a PS Eye. You can use the dashboard and play Neon Hat in **Yön** mode with the camera off.

1. Connect the PS Eye directly to the PC. Check Device Manager. The tested setup uses iPi Soft WinUSB on **the camera interface only** (USB `1415:2000`, interface `00`). Leave the microphone, Bluetooth adapter and other USB devices untouched.
2. Install Visual Studio 2022 Build Tools with **Desktop development with C++** and the Windows SDK. Run `.\Setup.cmd --eye` from the project folder in **x64 Native Tools Command Prompt for VS 2022**. This builds the helpers with [PS3EYEDriver](https://github.com/zelmon64/PS3EYEDriver/tree/c8d80a6f705c0a40887d60963991fc92c46530be) and [libusb 1.0.30](https://github.com/libusb/libusb/releases/tag/v1.0.30).
3. Place the camera near the centre of the display facing your hands. Enable **PS Eye** in Studio. Keep the two spheres apart in the preview.
4. Select a visible controller. Hold its sphere in the middle of the image, **50 cm from the lens to the sphere centre**. Enter `50` and click **Calibrate depth**. Both controllers share the scale. Repeat after changing the lens setting.

<details>
<summary>Camera or brush missing?</summary>

For a blank preview, close other camera readers, try a direct USB port and check the optional build. For missing strokes, check the tracking rings and both trigger bars. Run one canvas at a time. The standalone canvas reads the WebSocket and the TouchDesigner project listens on UDP 9000.

</details>

## How tracking works

The controller reports motion over Bluetooth. The bridge estimates orientation as a quaternion (W, X, Y, Z). Heading can drift. A single glowing sphere gives a position but cannot tell how the handle twists.

The camera estimates depth from the sphere’s apparent size. If the spheres overlap or leave the frame, Studio dims the last position and eases back on recovery. In your own projects, [check the pose flags](docs/OSC.md) before drawing so a tracking gap doesn’t leave a stray line.

## Development

Run the tests from the repository root after setup. The JavaScript tests require Node.js. Hardware checks are separate.

```powershell
.venv\Scripts\python.exe -B -m unittest discover -s tests
node tests/games.mjs
node tests/test-preview.mjs
```

See [DESIGN.md](docs/DESIGN.md) for the website, interactive controller model and Neon Hat build.

## License

[MIT](LICENSE) for Move Studio’s original code. Dependencies retain their own licenses. The Windows runtime and camera libraries are downloaded separately. TouchDesigner is available from [Derivative](https://derivative.ca/).

[Three.js](ui/THREE-LICENSE.txt) · [Stageshow](website/hero/kit/LICENSE) · [React and bundled notices](website/public/hero/hero.js.LEGAL.txt) · [Geist](website/public/fonts/geist-LICENSE.txt) · [Geist Mono](website/public/fonts/geist-mono-LICENSE.txt)

Independent community project. PlayStation and PlayStation Move are trademarks of Sony Interactive Entertainment.
