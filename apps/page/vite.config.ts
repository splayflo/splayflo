import { defineConfig } from "vite";

export default defineConfig({
  base: "/p/",
  build: { license: { fileName: "THIRD_PARTY_LICENSES.json" } },
  server: {
    port: 4328,
    strictPort: true,
    proxy: { "/api": "http://localhost:3001" },
  },
  preview: {
    proxy: { "/api": process.env.PAGE_PREVIEW_API ?? "http://127.0.0.1:3001" },
  },
});
