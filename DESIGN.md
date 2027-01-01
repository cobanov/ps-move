# Website

Move Studio uses the desktop application's controller geometry as an interactive product illustration. Drag the pair or use the arrow keys and Home with the viewer focused. The two sphere colours match the brushes. The 26-second video replays a saved two-handed drawing, then shows recorded sensor plots with paths extracted from the coloured lights and a recorded Neon Hat round. The stroke timing is illustrative. Only the edited silent demo is distributed.

Geist sets headlines and body text. Geist Mono identifies technical details. Both are self-hosted. Dark graphite surfaces leave colour to the products and artwork. The layout collapses to a single column on small screens.

## Build

Use Node.js with npm. In `web`, run `npm ci` then `npm run build` to bundle the viewer into `www/hero`. The static files in `www` can be served from the root of any HTTP server. From the repository root, run `py -3.12 -m http.server 5186 --bind 127.0.0.1 --directory www` for local review.

`www/wrangler.jsonc` targets the official domain. Before hosting a fork, replace the domain, links and metadata, remove the OpenAnalytics script and update the privacy text. No visitor analytics run in the desktop bridge.

[Viewer checks](web/hero/REHEARSAL.md)

## Neon Hat

The game starts at `ui/games.html`. The round loop lives in `ui/games.js`, with title motion in `ui/lobby.js`, calibration in `ui/prepare.js` and hit detection in `ui/blades.js`. The desktop dashboard links directly to the game. The browser entry is `/play/`. Older bookmarks with a game fragment also open Neon Hat.

Run `node tests/games.mjs` from the repository root. For game-only changes, run `node arcade.mjs` from `web` after installing dependencies. Commit the rebuilt `www/play` files with the source.

## Browser mode

The build bundles the same game logic as the local dashboard into `www/play`. The presence of the browser connect button selects `ui/webhid.js`. The normal local page uses its existing WebSocket. The hosted game has no sensor upload, camera preview or analytics SDK. Its network policy blocks data connections. `ui/move-input.js` accepts the WebHID report ID separately from the payload and returns a pose only after the controller settles.

The viewer samples an object-space grain texture for plastic, a separate light diffuser shader and a half-resolution reflection target. Open full screen to adjust zoom. The drawing buffer is capped at 4.2 megapixels. Reduced motion disables idle rotation and automatic video playback. The chapter player uses a local Blob so chapter seeking also works when a static host ignores range requests.
