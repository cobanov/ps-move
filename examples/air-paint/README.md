# Air Paint

**Windows preview 0.1.1** · Select **Air Paint** in the [desktop preview](../../desktop/README.md) and enable PS Eye. The integrated canvas uses the local WebSocket. Use **Çizim aç** to reopen a JSON painting. **PNG + JSON** starts both downloads. Switching tabs or hiding the window keeps the drawing in memory. Export before exiting or refreshing the app. Opening JSON works with the standard package. Live drawing currently needs the private PS Eye package. The separate TouchDesigner project and Python canvas below still use OSC.

![A two-handed Air Paint drawing](../../website/public/img/paint.png)

Every point stores the sphere centre in metres and trigger pressure. Each hand has its own stroke history. You can undo a line in one colour while leaving the other colour intact.

## Start a session

1. Follow the [camera setup](../../README.md#add-the-camera). Start Move Studio, turn on PS Eye and check that each lit sphere has a tracking ring.
2. Choose **one** canvas. Running both causes Circle to save two separate drawings.
   - **TouchDesigner** — Tested with [2025.33550](https://derivative.ca/release/202533550/75830). Activate your own license. Open [AirPaint.toe](AirPaint.toe) with [airpaint.py](airpaint.py) beside it. The Script TOP executes local Python, so open only a trusted copy. Press **F1** for Perform Mode and **Esc** to return. Close other OSC receivers on UDP 9000.
   - **Standalone** — Double-click [Paint.cmd](Paint.cmd) on Windows. This uses the same canvas code and reads the dashboard WebSocket. TouchDesigner is optional.
3. Separate the two lit spheres in view. Hold T on either or both hands and move. Release to finish a stroke. Move closer to the lens, then farther away, and press Triangle to see the depth.

| Control | Action |
| --- | --- |
| T | Draw. More pressure makes a wider line. |
| Square | Undo the latest stroke from this hand. |
| Cross | Clear this hand's strokes. |
| Triangle | Toggle orbit around the drawing. |
| Circle | Save both colours in one PNG and one JSON file. |

Files go in `%USERPROFILE%\Pictures\Move Studio`. Matching names identify a pair. The JSON contains `hands[].rgb` and `hands[].strokes`. Each stroke is a sequence of `[x, y, z, pressure]`. Positive axes point right, up and away from the camera. Pressure runs from 0 to 1.

The OSC receiver checks that the pose is valid and belongs to the current frame. It breaks a stroke on tracking loss or after 150 ms of silence to avoid drawing a line through a blind spot. Keep both spheres in frame and use a steady exposure.

## Inside TouchDesigner

`/project1/out1` is a Script TOP. [callbacks.py](callbacks.py) loads the adjacent engine, which reads local OSC bundles and renders the drawing with NumPy and OpenCV. The [OSC guide](../../docs/OSC.md) covers building a separate CHOP network.

To rebuild the .toe after editing the callbacks, close the project and back up any changes. Run `py -3.12 examples\air-paint\build_toe.py "C:\path\to\TouchDesigner"` from the repository root, passing the installation directory containing `bin` and `Samples`. This replaces the generated project.
