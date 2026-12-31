import path from "node:path";
import { fileURLToPath } from "node:url";
import { colorPlugin } from "@splayflo/uikit/vite";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { offlineBuild } from "./offlineBuild";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
// The API the preview proxies to: the dev server's port, or a check's scratch
// server on its own port.
const previewApi = process.env.MUSE_PREVIEW_API ?? "http://127.0.0.1:3001";

export default defineConfig({
  // The favicon and touch icon are shared by every app.
  publicDir: path.resolve(rootDir, "../../packages/uikit/public"),
  envPrefix: ["PUBLIC_", "VITE_"],
  build: {
    license: { fileName: "THIRD_PARTY_LICENSES.json" },
    rollupOptions: {
      input: {
        index: path.resolve(rootDir, "index.html"),
        muse: path.resolve(rootDir, "src/main.tsx"),
      },
      preserveEntrySignatures: "strict",
    },
  },
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      // Colocated route tests are not routes.
      routeFileIgnorePattern: "\\.test\\.",
    }),
    react(),
    colorPlugin(),
    tailwindcss(),
    // Resolves `@/` per the importer's nearest tsconfig, so workspace
    // packages shipped as raw source (@splayflo/flow, @splayflo/uikit)
    // resolve `@/` against their own src, not this app's.
    tsconfigPaths({ root: path.resolve(rootDir, "../..") }),
    offlineBuild(),
  ],
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
  },
  server: {
    port: 4323,
  },
  preview: {
    proxy: {
      "/api": previewApi,
      "/openapi": previewApi,
    },
  },
});
