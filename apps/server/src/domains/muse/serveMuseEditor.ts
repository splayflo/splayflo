import { lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { PAGE_ID_PATTERN } from "@splayflo/wire";
import { resolveApplicationDataRoot } from "@/utils/resolveApplicationDataRoot";

const PUBLIC_FILES = new Set([
  "/muse-sw.js",
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/fonts/google-sans-flex-latin-wght.woff2",
  "/fonts/google-sans-flex-LICENSE.txt",
]);
const EDITOR_ROUTE = /^\/flow(?:\/[^/]+)?\/?$/;
const ASSET =
  /^\/assets\/[\w-][\w.-]*\.(?:css|js|wasm|woff2?|webmanifest|png|svg|webp|jpg)$/;
const PAGE_ID = new RegExp(PAGE_ID_PATTERN);
const PAGE_ROUTE = /^\/p\/([^/]+)\/?$/;
const PAGE_ASSET = /^\/assets\/[\w-][\w.-]*\.(?:css|js)$/;
const APPS_DIR = dirname(resolveApplicationDataRoot());

/**
 * Only the standalone listener serves the editor and Web Page builds.
 * Leave the API, auth and OAuth discovery to the normal application gate.
 */
export function serveMuseEditor(request: Request, apps = APPS_DIR) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return;
  }
  const { pathname } = new URL(request.url);
  const page = pathname.startsWith("/p/");
  const buildPath = page ? pathname.slice(2) : pathname;
  const index = page
    ? PAGE_ID.test(PAGE_ROUTE.exec(pathname)?.[1] ?? "")
    : pathname === "/" ||
      pathname === "/index.html" ||
      EDITOR_ROUTE.test(pathname);
  const asset = (page ? PAGE_ASSET : ASSET).test(buildPath);
  if (!(index || asset || PUBLIC_FILES.has(pathname))) {
    return;
  }
  const app = join(apps, page ? "page" : "muse");
  const directory = join(app, "dist");
  const file = join(directory, index ? "index.html" : buildPath);
  const parent = dirname(file);
  const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false });
  if (
    !(
      stat(apps)?.isDirectory() &&
      stat(app)?.isDirectory() &&
      stat(directory)?.isDirectory()
    ) ||
    (parent !== directory && !stat(parent)?.isDirectory()) ||
    !stat(file)?.isFile()
  ) {
    const message =
      index && request.method === "GET"
        ? "Run bun run build to prepare the Muse editor and Web Page."
        : null;
    return new Response(message, {
      status: index ? 503 : 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const body = Bun.file(file);
  const headers = new Headers({
    "Content-Type": body.type,
    "Cache-Control": asset ? "public, max-age=31536000, immutable" : "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (page && index) {
    headers.set("X-Robots-Tag", "noindex");
  } else if (index) {
    // Same shell protocol as the same-origin build in apps/muse/offlineBuild.ts.
    headers.set("X-Muse-Offline-Protocol", "1");
    headers.set("Content-Security-Policy", "frame-ancestors 'none'");
    // Keep Origin on same-origin POSTs without sending the canvas URL.
    headers.set("Referrer-Policy", "strict-origin");
  } else if (pathname.endsWith(".webmanifest")) {
    headers.set("Content-Type", "application/manifest+json");
  }
  return new Response(request.method === "HEAD" ? null : body, { headers });
}
