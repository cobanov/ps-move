# Website

Move Studio uses the desktop application's controller geometry as an interactive product illustration. Drag the pair or use the arrow keys and Home with the viewer focused. The two sphere colours match the brushes. The feature strip shows a saved two-handed drawing, the dashboard with camera hidden and the arcade.

Geist sets headlines and body text. Geist Mono identifies technical details. Both are self-hosted. Dark graphite surfaces leave colour to the products and artwork. The layout collapses to a single column on small screens.

## Build

Use Node.js with npm. In `web`, run `npm ci` then `npm run build` to bundle the viewer into `www/hero`. The static files in `www` can be served from the root of any HTTP server. From the repository root, run `py -3.12 -m http.server 5186 --bind 127.0.0.1 --directory www` for local review.

`www/wrangler.jsonc` targets the official domain. Before hosting a fork, replace the domain, links and metadata, remove the OpenAnalytics script and update the privacy text. No visitor analytics run in the desktop bridge.

[Viewer checks](web/hero/REHEARSAL.md)
