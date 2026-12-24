import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "./style.css";

// Pre-bundle Worker-only dependencies before browser tests exercise encrypted backup.
if (import.meta.env.DEV) {
  await import("hash-wasm");
  await import("ajv/dist/2020.js");
}

import { startApp } from "./app/app.ts";

void startApp();
