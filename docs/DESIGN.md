# Website

Move Studio uses the desktop application's controller geometry as an interactive product illustration. Drag the pair or use the arrow keys and Home with the viewer focused. The two sphere colours match the brushes. The 26-second video replays a saved two-handed drawing, then shows recorded sensor plots with paths extracted from the coloured lights and a recorded Neon Hat round. The stroke timing is illustrative. Only the edited silent demo is distributed.

Geist sets headlines and body text. Geist Mono identifies technical details. Both are self-hosted. Dark graphite surfaces leave colour to the products and artwork. The layout collapses to a single column on small screens.

## Repository layout

All paths below are relative to the repository root.

| Location | Purpose |
| --- | --- |
| `Setup.cmd` and `Start.cmd` | Install dependencies and open the desktop dashboard. |
| `scripts/` | Windows setup and the `Pair.cmd` pairing launcher. |
| `src/core/` and `src/bluetooth/` | PS Move API bindings, device slots and Windows pairing. |
| `src/tracking/` and `native/ps-eye/` | Orientation, optical tracking and native camera helpers. |
| `src/bridge/` | The local server, Python client and OSC output. |
| `ui/` | Studio dashboard and the shared controller model. |
| `games/neon-hat/` | Game code and assets for desktop and browser play. |
| `examples/` | Air Paint and the TouchDesigner receiver. |
| `website/` | Build scripts, viewer source and the deployable `public/` directory. |
| `tests/` and `docs/` | Regression checks, guides and demo clips. |

From the root, run `.venv\Scripts\python.exe -m src.bridge.dashboard --no-window` to start the local bridge without opening a window. Run `.venv\Scripts\python.exe -m src.bridge.client` in a second terminal to inspect live reports. The bridge keeps device slots, calibration and idle settings in the project root. These files are ignored by Git.

## Build

Use Node.js with npm. In `website`, run `npm ci` then `npm run build` to bundle the viewer into `website/public/hero`. The static files in `website/public` can be served from the root of any HTTP server. From the repository root, run `py -3.12 -m http.server 5186 --bind 127.0.0.1 --directory website/public` for local review.

`website/public/wrangler.jsonc` targets the official domain. Before hosting a fork, replace the domain, links and metadata, remove the OpenAnalytics script and update the privacy text. No visitor analytics run in the desktop bridge.

[Viewer checks](../website/hero/REHEARSAL.md)

## Neon Hat

The game starts at `games/neon-hat/games.html`. The round loop lives in `games/neon-hat/games.js`, with title motion in `games/neon-hat/lobby.js`, calibration in `games/neon-hat/prepare.js` and hit detection in `games/neon-hat/blades.js`. The desktop dashboard links directly to the game. The browser entry is `/play/`. Older bookmarks with a game fragment also open Neon Hat.

Run `node tests/games.mjs` from the repository root. For game-only changes, run `node arcade.mjs` from `website` after installing dependencies. Commit the rebuilt `website/public/play` files with the source.

## Browser mode

The build bundles the same game logic as the local dashboard into `website/public/play`. The presence of the browser connect button selects `games/neon-hat/webhid.js`. The normal local page uses its existing WebSocket. The hosted game has no sensor upload, camera preview or analytics SDK. Its network policy blocks data connections. `games/neon-hat/move-input.js` accepts the WebHID report ID separately from the payload and returns a pose only after the controller settles.

The viewer samples an object-space grain texture for plastic, a separate light diffuser shader and a half-resolution reflection target. Open full screen to adjust zoom. The drawing buffer is capped at 4.2 megapixels. Reduced motion disables idle rotation and automatic video playback. The chapter player uses a local Blob so chapter seeking also works when a static host ignores range requests.
