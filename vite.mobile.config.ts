import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Static (client-only) build used for the Android APK.
 *
 * The normal `vite.config.ts` builds a TanStack Start *server* app (SSR + Nitro/Vercel),
 * which cannot run inside an APK. This config builds the very same React app as plain
 * static files into `dist-mobile/`, which Capacitor then wraps into an Android app.
 *
 *   npm run build:mobile
 */
const srcDir = fileURLToPath(new URL("./src", import.meta.url)) + "/";

export default defineConfig({
  base: "./",
  plugins: [tailwindcss(), viteReact()],
  resolve: {
    alias: [{ find: /^@\//, replacement: srcDir }],
  },
  build: {
    outDir: "dist-mobile",
    emptyOutDir: true,
    rollupOptions: {
      // `mobile.html` is renamed to `index.html` by scripts/finalize-mobile.mjs
      input: fileURLToPath(new URL("./mobile.html", import.meta.url)),
    },
  },
});
