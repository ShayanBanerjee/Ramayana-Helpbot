import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";

// `npm run preview` serves the build with the same security headers as nginx, so a policy that breaks the site shows here first.
const headers = () =>
  Object.fromEntries(
    [...fs.readFileSync(new URL("../deploy/templates/headers.conf", import.meta.url), "utf8").matchAll(/^add_header (\S+) "(.*)" always;$/gm)]
      .filter(([, name]) => name !== "Strict-Transport-Security")
      .map(([, name, value]) => [name, value])
  );
const proxy = { "/api": { target: "http://localhost:8080", changeOrigin: true } };

// Proxy /api to Flask backend. changeOrigin rewrites the Host header the
// backend sees to localhost:8080, so Flask's url_for(_external=True) (used
// to build OAuth redirect_uri values) generates the backend's own address
// consistently, regardless of which origin the browser is actually on.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Libraries change far less often than our own code, so a returning reader keeps them cached.
        manualChunks: { react: ["react", "react-dom"], prose: ["react-markdown", "axios"] },
      },
    },
  },
  server: { proxy },
  preview: { proxy, headers: headers() },
  test: {
    environment: "jsdom",
    setupFiles: "./src/setupTests.js",
    globals: true,
  },
});
