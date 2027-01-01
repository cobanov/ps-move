import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The dashboard and Air Paint share one copy of the same Three.js renderer
// that is already shipped with the controller models.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^three$/,
        replacement: fileURLToPath(
          new URL("../../ui/three.module.js", import.meta.url),
        ),
      },
    ],
  },
});
