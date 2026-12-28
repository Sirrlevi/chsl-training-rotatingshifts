// Capacitor expects dist-mobile/index.html; Vite emitted dist-mobile/mobile.html.
import { existsSync, renameSync } from "node:fs";

const from = "dist-mobile/mobile.html";
const to = "dist-mobile/index.html";

if (existsSync(from)) {
  renameSync(from, to);
  console.log(`[mobile] ${from} -> ${to}`);
} else if (!existsSync(to)) {
  console.error("[mobile] build output not found — did `vite build` fail?");
  process.exit(1);
}
