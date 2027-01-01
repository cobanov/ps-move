# Controller viewer

- Product — two interactive models made with the same Three.js geometry as the desktop dashboard.
- Character — a turquoise left wand and a pink right wand, oriented to keep the controls visible.
- World — graphite background with faint orbit lines.
- Moments — inspect the pair, rotate the buttons into view and reset with Home.
- Signature — the two sphere colours continue into the drawing below.

## Browser checks

1. Load the site on desktop and a narrow phone. Check the two spheres, handles and captions at both widths.
2. Drag horizontally to turn the handles and vertically with a mouse to inspect the ports. Verify vertical scrolling still works on touch screens.
3. Tab to the viewer and use the arrow keys, then Home.
4. With reduced motion enabled, wait until the scene is still. Input should still work. With WebGL or JavaScript disabled, check the static poster.
5. Check the console for rendering errors. The illustration uses no controller or camera input.
