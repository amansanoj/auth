import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/.well-known": "http://127.0.0.1:8787",
      "/oauth2": "http://127.0.0.1:8787",
      "/health": "http://127.0.0.1:8787",
    },
  },
});
