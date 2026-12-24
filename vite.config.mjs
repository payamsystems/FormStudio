import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    include: ["hash-wasm", "ajv/dist/2020.js"],
  },
});
