# Move Studio

Use two PS3 Move controllers as pressure-sensitive 3D brushes, motion controllers for games, or live inputs for an installation. Move Studio runs on Windows and streams data to Python and TouchDesigner on the same PC.

[Play in the browser](https://psmove.cobanov.dev/play/#slice) · [Watch the demo](https://psmove.cobanov.dev/#inside) · [Website](https://psmove.cobanov.dev) · [Download source](https://github.com/cobanov/ps-move/archive/refs/heads/main.zip) · [Air Paint](painting/README.md) · [OSC reference](docs/OSC.md)

![Two strokes drawn simultaneously with real PS Move controllers in Air Paint](www/img/paint.png)

**Start with Bluetooth.** A single wand is enough to inspect buttons, trigger pressure, battery, accelerometer, gyroscope, magnetometer and orientation. Add a second for two-handed play. Add a PS Eye to record the position of each lit sphere.

## Browser arcade · experimental

If Windows already recognizes your ZCM1 over Bluetooth, try [Neon Hat](https://psmove.cobanov.dev/play/#slice), [archery](https://psmove.cobanov.dev/play/#bow) or [fishing](https://psmove.cobanov.dev/play/#fish) in desktop Chrome or Edge. You can skip Python, the desktop bridge and camera for these games.

1. Disconnect USB, tap PS and check that the controller connects to Windows.
2. Click **Kol bağla** on the game page and choose the motion controller in the browser picker. Set it down for one second to let the game zero the gyroscope. Wait for a report rate and the ready message.
3. To use both hands in Neon Hat, click **İkinci kolu bağla** and select a different controller. Hold the wands facing forward. Press MOVE to start preparation, then MOVE on each hand to centre it.
4. MOVE resets aim in play. Start pauses the round. **Bağlantıyı kes** releases the browser handles. If the picker is empty, check OS pairing, browser support and whether another application owns the device.

The [WebHID](https://developer.chrome.com/docs/capabilities/hid) path reads input locally with your permission. The first pairing still requires writing the host Bluetooth address over USB using the [pairing workflow](https://psmoveapi.readthedocs.io/en/latest/pairing.html). The [Web Bluetooth API](https://developer.chrome.com/docs/capabilities/bluetooth) targets BLE devices and cannot do this Classic Bluetooth setup. The browser estimates orientation with a stationary bias and approximate gyro gains. Use the desktop version for optical tracking, calibrated motion, OSC, lamp and rumble controls. The report decoder was checked against physical ZCM1 input. End-to-end WebHID hardware compatibility is still under test.

## Get moving

Tested with Windows 11 Pro x64, Intel Wireless Bluetooth using the Windows stack, two ZCM1 wands and one PS3 Eye. Other adapters and controller revisions are unverified.

1. Charge the wands. Use a Mini-USB **data** cable. One cable is enough.
2. Install [Python 3.12 x64](https://www.python.org/downloads/windows/) with the Windows launcher. Extract the ZIP into a writable folder. Open a terminal in that folder and run the following command.

   ```powershell
   py -3.12 setup.py
   ```

   Setup creates `.venv`, installs the pinned Python dependencies and downloads the verified Windows build of [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) into `vendor`. You do not need a separate tracking service.

3. Connect **one** wand over USB. Right-click `Pair.cmd` and choose **Run as administrator**. Wait for the unplug prompt, disconnect the cable, then tap the small PS button every couple of seconds until connected. Repeat for the other wand.
4. Double-click `Start.cmd` as your regular user. Open [Move Studio](http://127.0.0.1:8765/) if the window does not appear. Confirm the Bluetooth label, a changing report rate and a response when you squeeze T.

Pairing writes the PC's Bluetooth address to that wand. Returning to a console requires pairing again. The helper can temporarily change radio visibility and incoming connections, then attempts to restore their previous state. It requests admin access for the Move-specific Windows HID reconnect setting (`VirtuallyCabled`). Check the restoration result in the console. Setup installs no Bluetooth or camera drivers.

![Move Studio showing two wands, live graphs and camera controls](www/img/studio.png)

### Get a comfortable neutral pose

Hold the wand upright, buttons facing you. **Recenter** or **Start + Select** for 0.7 seconds resets heading. **Full** sets the entire current orientation as upright, including tilt. Heading can drift over time. The sphere supplies a position, so it cannot independently correct the wand's twist.

**Idle light** turns off the sphere when the controller rests. Bluetooth reports continue. To turn off a wand, hold the small PS button for about ten seconds until the status light goes out. Tap PS to reconnect. Use **Stop bridge** to release the devices when switching apps.

## Add the camera

Air Paint needs this step. The dashboard and orientation games work without it.

1. Connect the PS Eye directly to the PC. The tested camera used iPi Soft WinUSB on **the camera interface only** (USB `1415:2000`, interface `00`). Check Device Manager before making changes. Leave the microphone, Bluetooth adapter and other USB devices alone.
2. Install Visual Studio 2022 Build Tools with Desktop development with C++ and the Windows SDK. Open **x64 Native Tools Command Prompt for VS 2022** in the project folder and run `py -3.12 setup.py --eye`. This builds the camera helpers using [PS3EYEDriver](https://github.com/zelmon64/PS3EYEDriver/tree/c8d80a6f705c0a40887d60963991fc92c46530be) and [libusb 1.0.30](https://github.com/libusb/libusb/releases/tag/v1.0.30).
3. Place the camera near the centre of the display facing your hands. Enable **PS Eye**. Leave room around both wands and keep the spheres separated in the image.
4. Select one visible wand. Hold its sphere at the centre of the image, **50 cm from the lens to the centre of the sphere**. Enter `50` in the centimetre field and click **Calibrate depth**. One measurement sets the shared camera scale. Repeat after changing the lens setting.

Single-camera depth is estimated from apparent sphere size. Direct sunlight, overlapping spheres and clipping at the edge of the frame can interrupt tracking. The dashboard dims the last known position during loss and eases back on recovery. Use the validity flags for input.

## Make something

| Project | Try it |
| --- | --- |
| [Air Paint](painting/README.md) | Open `painting/AirPaint.toe` in TouchDesigner or run `Paint.cmd`. Squeeze both triggers, rotate the drawing with Triangle and save with Circle. |
| [Move Arcade](http://127.0.0.1:8765/ui/games.html) | Select **Arcade** in the dashboard. Fish in Ay Gölü, draw a bow in Kızıl Vadi or use two blades in Neon Hat. Menus are in Turkish. |
| [OSC](docs/OSC.md) | Listen on `127.0.0.1:9000` for two independent streams. |
| [Python](client.py) | Run `.venv\Scripts\python.exe client.py` while Studio is open. The client shares the running bridge. |

![Neon Hat, the two-handed slicing game](www/img/arcade.png)

### Read a live frame from Python

Save this alongside `client.py` and use the project interpreter.

```python
from client import state

for wand in state()["devices"]:
    sample = wand.get("data")
    if sample:
        print(wand["id"], sample["trigger"], sample["quat"])
```

For continuous input, iterate over `client.updates()` with `async for`. The dashboard, WebSocket and OSC default to loopback. Keep them local. The hosted arcade is a separate, read-only WebHID client. It never opens a connection to the desktop bridge.

## Troubleshooting

- **USB preview but no inputs** — Unplug and connect over Bluetooth. If the red light stays dark, charge longer before retrying. USB can drive the sphere and motor without live input.
- **No camera image** — Close other camera readers, check the video interface and try a direct USB port. Ensure the optional build succeeded.
- **Two cursors but no strokes** — Check for two visible tracking rings and movement on both trigger bars. Only one application should own the OSC input port.
- **No response after a restart** — Start the bridge once, then briefly press PS on each charged wand.

## Development

Run these checks from the repository root after setup. The JavaScript tests require Node.js. They cover interaction logic and do not verify hardware.

```powershell
.venv\Scripts\python.exe -B -m unittest discover -s tests
node tests/games.mjs
node tests/test-preview.mjs
```

See [website development](DESIGN.md) for the interactive controller model and static site.

## Credits and license

Original code is available under the [MIT license](LICENSE). Dependencies retain their own licenses. The Windows runtime and camera libraries are fetched separately. TouchDesigner is separate software from [Derivative](https://derivative.ca/).

- [Three.js](ui/THREE-LICENSE.txt) for rendering and [gokayfem's shader work](ui/SHADER-LICENSE.txt) for the water effect.
- [Stageshow](web/hero/kit/LICENSE) for reduced-motion support. [React and bundled notices](www/hero/hero.js.LEGAL.txt).
- [Geist](www/fonts/geist-LICENSE.txt) and [Geist Mono](www/fonts/geist-mono-LICENSE.txt) from Vercel.

Independent community project. PlayStation and PlayStation Move are trademarks of Sony Interactive Entertainment.
