import { expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { serveMuseEditor } from "./serveMuseEditor";

test("standalone navigation, offline shell and missing chunks use distinct responses", async () => {
  const apps = mkdtempSync(join(import.meta.dir, ".editor-"));
  const root = join(apps, "muse/dist");
  const request = (path: string, method = "GET") =>
    serveMuseEditor(
      new Request(new URL(path, "http://127.0.0.1").href, { method }),
      apps
    );
  try {
    expect(request("/flow")?.status).toBe(503);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "index.html"), "<main>Muse</main>");
    writeFileSync(join(root, "muse-sw.js"), "// worker");
    mkdirSync(join(root, "assets"));
    writeFileSync(join(root, "assets/muse-hash.js"), "// app");
    writeFileSync(join(root, "assets/app-hash.webmanifest"), "{}");
    for (const path of [
      "/",
      "/index.html",
      "/flow?mockLlm=1",
      "/flow/canvas-2",
    ]) {
      const page = request(path);
      expect(await page?.text()).toBe("<main>Muse</main>");
      expect(page?.headers.get("Cache-Control")).toBe("no-cache");
      expect(page?.headers.get("Referrer-Policy")).toBe("strict-origin");
      expect(page?.headers.get("X-Muse-Offline-Protocol")).toBe("1");
      expect(page?.headers.get("Content-Type")).toContain("text/html");
    }
    expect(request("/flow", "HEAD")?.body).toBeNull();
    expect(request("/muse-sw.js")?.headers.get("Content-Type")).toContain(
      "javascript"
    );
    expect(
      request("/assets/app-hash.webmanifest")?.headers.get("Content-Type")
    ).toBe("application/manifest+json");
    const app = request("/assets/muse-hash.js");
    expect(await app?.text()).toBe("// app");
    expect(app?.headers.get("Cache-Control")).toContain("immutable");
    const missing = request("/assets/obsolete.js");
    expect(missing?.status).toBe(404);
    expect(missing?.headers.get("Cache-Control")).toBe("no-store");
    expect(request("/flow", "POST")).toBeUndefined();
    for (const path of [
      "/api/me",
      "/api/auth/local",
      "/.well-known/oauth-authorization-server/api/auth",
      "/.env",
      "/assets/..%2Fsqlite.db",
      "/assets/dist.js.map",
    ]) {
      expect(request(path)).toBeUndefined();
    }
    symlinkSync("../index.html", join(root, "assets/linked.js"));
    expect(request("/assets/linked.js")?.status).toBe(404);
    renameSync(join(root, "assets"), join(root, "elsewhere"));
    symlinkSync("elsewhere", join(root, "assets"));
    expect(request("/assets/muse-hash.js")?.status).toBe(404);
  } finally {
    rmSync(apps, { recursive: true, force: true });
  }
});

test("standalone Muse serves the consent font and its license at stable URLs", async () => {
  const apps = mkdtempSync(join(import.meta.dir, ".fonts-"));
  const fonts = join(apps, "muse/dist/fonts");
  const request = (path: string, method = "GET") =>
    serveMuseEditor(new Request(`http://127.0.0.1${path}`, { method }), apps);
  try {
    mkdirSync(fonts, { recursive: true });
    for (const [file, type, content] of [
      ["google-sans-flex-latin-wght.woff2", "font/woff2", "wOF2"],
      ["google-sans-flex-LICENSE.txt", "text/plain", "SIL Open Font License"],
    ]) {
      const path = `/fonts/${file}`;
      writeFileSync(join(fonts, file), content);
      const response = request(path);
      expect(response?.status).toBe(200);
      expect(await response?.text()).toBe(content);
      expect(response?.headers.get("Content-Type")).toContain(type);
      expect(response?.headers.get("Cache-Control")).toBe("no-cache");
      const head = request(path, "HEAD");
      expect(head?.status).toBe(200);
      expect(head?.headers.get("Content-Type")).toContain(type);
      expect(head?.body).toBeNull();
      expect(request(path, "POST")).toBeUndefined();
      expect(request(`/p${path}`)).toBeUndefined();
      rmSync(join(fonts, file));
      const missing = request(path);
      expect(missing?.status).toBe(404);
      expect(missing?.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(request("/fonts/other.woff2")).toBeUndefined();
    expect(request("/fonts/other-LICENSE.txt")).toBeUndefined();
  } finally {
    rmSync(apps, { recursive: true, force: true });
  }
});

test("standalone page links load their own shell and assets without claiming API routes", async () => {
  const apps = mkdtempSync(join(import.meta.dir, ".pages-"));
  const page = join(apps, "page/dist");
  const editor = join(apps, "muse/dist");
  const request = (path: string, method = "GET") =>
    serveMuseEditor(
      new Request(`http://127.0.0.1:3001${path}`, { method }),
      apps
    );
  const id = "aB3_-xYz0123456789AbCd";
  const link = `/p/${id}`;
  try {
    mkdirSync(join(editor, "assets"), { recursive: true });
    writeFileSync(join(editor, "index.html"), "editor");
    writeFileSync(join(editor, "assets/index-hash.js"), "// editor");
    mkdirSync(join(page, "assets"), { recursive: true });
    const html =
      '<div id="room"></div><script src="/p/assets/index-hash.js"></script>';
    writeFileSync(join(page, "index.html"), html);
    writeFileSync(join(page, "assets/index-hash.js"), "// room");
    writeFileSync(join(page, "assets/index-hash.css"), "#room {}");
    for (const path of [link, `${link}/?v=1`]) {
      const response = request(path);
      expect(response?.status).toBe(200);
      expect(await response?.text()).toBe(html);
      expect(response?.headers.get("Content-Type")).toContain("text/html");
      expect(response?.headers.get("Cache-Control")).toBe("no-cache");
      expect(response?.headers.get("X-Robots-Tag")).toBe("noindex");
      expect(response?.headers.has("X-Muse-Offline-Protocol")).toBe(false);
    }
    expect(request(link, "HEAD")?.body).toBeNull();
    for (const [file, type, content] of [
      ["index-hash.js", "javascript", "// room"],
      ["index-hash.css", "text/css", "#room {}"],
    ]) {
      const path = `/p/assets/${file}`;
      const response = request(path);
      expect(await response?.text()).toBe(content);
      expect(response?.headers.get("Content-Type")).toContain(type);
      expect(response?.headers.get("Cache-Control")).toBe(
        "public, max-age=31536000, immutable"
      );
      expect(response?.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(request(path, "HEAD")?.body).toBeNull();
    }
    expect(await request("/flow")?.text()).toBe("editor");
    expect(await request("/assets/index-hash.js")?.text()).toBe("// editor");
    const missing = request("/p/assets/obsolete.js");
    expect(missing?.status).toBe(404);
    expect(missing?.headers.get("Cache-Control")).toBe("no-store");
    expect(request(link, "POST")).toBeUndefined();
    expect(request("/p/assets/index-hash.js", "PUT")).toBeUndefined();
    for (const path of [
      `/api/pages/${id}`,
      `/api/muse/pages/${id}`,
      "/api/auth/local",
      "/openapi",
      "/p/short",
      `${link}/extra`,
      "/p/index.html",
      "/p/muse-sw.js",
      "/p/assets/..%2Findex.js",
      "/p/assets/subdir/index.js",
      "/p/assets/index.js.map",
    ]) {
      expect(request(path)).toBeUndefined();
    }
    symlinkSync("../index.html", join(page, "assets/linked.js"));
    expect(request("/p/assets/linked.js")?.status).toBe(404);
    renameSync(join(page, "assets"), join(page, "other"));
    symlinkSync("other", join(page, "assets"));
    expect(request("/p/assets/index-hash.js")?.status).toBe(404);
    renameSync(page, join(apps, "page/old"));
    const unavailable = request(link);
    expect(unavailable?.status).toBe(503);
    expect(unavailable?.headers.get("Cache-Control")).toBe("no-store");
    expect(await unavailable?.text()).toContain("bun run build");
    expect(request(link, "HEAD")?.body).toBeNull();
    symlinkSync("old", page);
    expect(request(link)?.status).toBe(503);
    renameSync(join(apps, "page"), join(apps, "old"));
    symlinkSync("muse", join(apps, "page"));
    expect(request(link)?.status).toBe(503);
  } finally {
    rmSync(apps, { recursive: true, force: true });
  }
});
