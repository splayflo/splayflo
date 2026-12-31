import { execFile } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { Plugin, ResolvedConfig } from "vite";
import { MUSE_OFFLINE_PROTOCOL } from "./src/offline/createOfflineAdmission";
import {
  MUSE_SHELL_PROTOCOL_HEADER,
  MUSE_SHELL_PROTOCOL_META,
  MUSE_WORKER_PATH,
} from "./src/offline/museShellProtocol";

const INDEX = "/index.html";
const PROTOCOL = String(MUSE_OFFLINE_PROTOCOL);
const PROTOCOL_META = `<meta name="${MUSE_SHELL_PROTOCOL_META}" content="${PROTOCOL}">`;
const IMMUTABLE = "public, max-age=31536000, immutable";
const run = promisify(execFile);

function revalidateIndex(
  response: ServerResponse,
  advertisesProtocol: boolean
): void {
  response.setHeader("Cache-Control", "no-cache");
  if (advertisesProtocol) {
    response.setHeader(MUSE_SHELL_PROTOCOL_HEADER, PROTOCOL);
  }
}

export function offlineBuild(): Plugin {
  let config: ResolvedConfig;
  return {
    name: "muse-offline-shell",
    configResolved(resolved) {
      config = resolved;
    },
    writeBundle: {
      order: "post",
      async handler(_, bundle) {
        const apiBase =
          config.env.PUBLIC_API_BASE_URL ?? config.env.PUBLIC_SERVER_URL;
        const retire = process.env.MUSE_OFFLINE_SHELL === "retire";
        if (apiBase !== "") {
          if (retire) {
            throw new Error(
              "The Muse retirement build requires a same-origin API"
            );
          }
          return;
        }
        const startup = resolve(config.root, "src/main.tsx");
        const entry = Object.values(bundle).find(
          (file) =>
            file.type === "chunk" &&
            file.isEntry &&
            file.facadeModuleId === startup &&
            file.exports.includes("startMuse")
        );
        if (!entry) {
          throw new Error("Vite did not emit an importable Muse startup entry");
        }
        await run(process.versions.bun ? process.execPath : "bun", [
          resolve(config.root, "emitMuseShell.ts"),
          resolve(config.root, config.build.outDir),
          retire ? "retire" : "active",
          `/${entry.fileName}`,
        ]);
      },
    },
    configurePreviewServer(server) {
      const outDir = resolve(server.config.root, server.config.build.outDir);
      const indexFile = resolve(outDir, `.${INDEX}`);
      const advertisesProtocol =
        existsSync(indexFile) &&
        readFileSync(indexFile, "utf8").includes(PROTOCOL_META);
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(
          request.url ?? "/",
          "http://muse-preview.local"
        ).pathname;
        if (pathname === MUSE_WORKER_PATH || pathname.startsWith("/assets/")) {
          const filename = resolve(outDir, `.${pathname}`);
          if (!statSync(filename, { throwIfNoEntry: false })?.isFile()) {
            response.setHeader("Cache-Control", "no-store");
            response.statusCode = 404;
            response.end();
            return;
          }
          response.setHeader(
            "Cache-Control",
            pathname === MUSE_WORKER_PATH ? "no-cache" : IMMUTABLE
          );
          if (pathname === MUSE_WORKER_PATH) {
            response.setHeader("Content-Type", "text/javascript");
          } else if (pathname.endsWith(".webmanifest")) {
            response.setHeader("Content-Type", "application/manifest+json");
          }
        } else if (pathname === INDEX) {
          revalidateIndex(response, advertisesProtocol);
        }
        next();
      });
      // Runs after Vite's SPA rewrite and before its HTML response.
      return () =>
        server.middlewares.use((request, response, next) => {
          if (request.url === INDEX) {
            revalidateIndex(response, advertisesProtocol);
          }
          next();
        });
    },
  };
}
