/// <reference lib="webworker" />

import {
  MUSE_OFFLINE_PROTOCOL,
  readOfflineAdmission,
  retireOfflineAdmission,
} from "@/offline/createOfflineAdmission";
import {
  isMuseShellObject,
  MUSE_SHELL_LAUNCH,
  MUSE_SHELL_PROTOCOL_HEADER,
  MUSE_SHELL_PROTOCOL_META,
  MUSE_SHELL_REPAIR,
  MUSE_SHELL_STATUS,
  MUSE_WORKER_PATH,
  type MuseShellBuild,
  type MuseShellFile,
  type MuseShellLaunchReply,
  type MuseShellStatus,
} from "@/offline/museShellProtocol";
import {
  type ShellCacheEntry,
  withShellCacheCatalog,
} from "./shellCacheCatalog";
import { isVerifiedShellManifest } from "./shellLaunch";
import {
  createShellLaunchState,
  markCacheForDeletion,
  shellCacheKey,
} from "./shellLaunchState";

const INDEX = "/index.html";
const MARKER = "/.muse-shell-complete";
const DEADLINE_MS = 10_000;
const REPAIR_DEADLINE_MS = 15_000;
const FETCH_CONCURRENCY = 4;
const CANVAS_PATH = /^\/flow\/[^/]+\/?$/;
const ENCODED_SEPARATOR = /%2f|%5c/i;
const PASSTHROUGH_PATH = /^\/(api|openapi|p)(\/|$)/;
// The retained build may differ from the requester for a descendant worker.
const HASHED_ASSET = /^\/assets\/(?:[^/]+\/)*[^/]+-[\w-]+\.[\w]+$/;
const PROTOCOL_MARKER = `<meta name="${MUSE_SHELL_PROTOCOL_META}" content="${MUSE_OFFLINE_PROTOCOL}">`;

declare const __MUSE_SHELL_BUILD__: MuseShellBuild | null;
declare const __MUSE_SHELL_RECOVERY_PAGE__: string;
declare const self: ServiceWorkerGlobalScope;

type ShellCache = {
  keys(): Promise<readonly Request[]>;
  put(url: string, response: Response): Promise<void>;
};

type ShellDeps = {
  origin: string;
  indexedDB: IDBFactory | null;
  recoveryPage: string;
  deadlineMs?: number;
  now?(): number;
  clientExists?(id: string): Promise<boolean>;
  caches: {
    match(
      url: string,
      options: { cacheName: string }
    ): Promise<Response | undefined>;
    open(name: string): Promise<ShellCache>;
    delete(name: string): Promise<boolean>;
  };
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
};

function isMuseNavigation(path: string): boolean {
  return (
    path === "/" ||
    path === "/flow" ||
    path === "/flow/" ||
    (CANVAS_PATH.test(path) && !ENCODED_SEPARATOR.test(path))
  );
}

function hasExpectedMime(path: string, response: Response): boolean {
  const mime = response.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  if (path.endsWith(".html")) {
    return mime === "text/html";
  }
  if (path.endsWith(".js") || path.endsWith(".mjs")) {
    return mime === "text/javascript" || mime === "application/javascript";
  }
  if (path.endsWith(".css")) {
    return mime === "text/css";
  }
  if (path.endsWith(".webmanifest")) {
    return mime === "application/manifest+json";
  }
  return mime !== "text/html";
}

function untilAborted<T>(
  signal: AbortSignal,
  run: () => Promise<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    run()
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener("abort", abort);
      });
  });
}

async function readWholeBody(
  response: Response,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    return new ArrayBuffer(0);
  }
  const abort = () => {
    reader.cancel(signal.reason).catch(() => undefined);
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      signal.throwIfAborted();
      const next = await reader.read();
      if (next.done) {
        break;
      }
      chunks.push(next.value);
      size += next.value.byteLength;
    }
    signal.throwIfAborted();
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes.buffer;
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}

async function fetchBuffered(
  deps: ShellDeps,
  url: string,
  accept: (response: Response) => boolean,
  batch?: AbortSignal
): Promise<{ bytes: ArrayBuffer; response: Response }> {
  const deadline = new AbortController();
  const signal = batch
    ? AbortSignal.any([batch, deadline.signal])
    : deadline.signal;
  const timer = setTimeout(
    () => deadline.abort(),
    deps.deadlineMs ?? DEADLINE_MS
  );
  try {
    return await untilAborted(signal, async () => {
      const response = await deps.fetch(url, {
        cache: "no-store",
        credentials: "omit",
        mode: "same-origin",
        redirect: "error",
        signal,
      });
      if (
        response.status !== 200 ||
        response.redirected ||
        !accept(response) ||
        signal.aborted
      ) {
        response.body?.cancel().catch(() => undefined);
        throw new Error(`Unexpected Muse shell response for ${url}`);
      }
      const bytes = await readWholeBody(response, signal);
      const headers = new Headers(response.headers);
      // Fetch exposes decoded bytes. Preserve security and MIME headers.
      headers.delete("content-encoding");
      headers.delete("content-length");
      headers.delete("transfer-encoding");
      return { bytes, response: new Response(bytes, { headers }) };
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchVerified(
  deps: ShellDeps,
  file: MuseShellFile,
  batch?: AbortSignal
): Promise<Response> {
  const url = new URL(file.path, deps.origin).href;
  const { bytes, response } = await fetchBuffered(
    deps,
    url,
    (result) => hasExpectedMime(file.path, result),
    batch
  );
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(digest, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  if (hex !== file.digest) {
    throw new Error(`Muse shell digest mismatch for ${file.path}`);
  }
  batch?.throwIfAborted();
  return response;
}

export function createMuseShellWorker(
  build: MuseShellBuild | null,
  deps: ShellDeps
) {
  const { caches, indexedDB, origin } = deps;
  const name = build ? shellCacheKey(build.id) : null;
  const now = deps.now ?? Date.now;
  const urlFor = (path: string) => new URL(path, origin).href;
  const markerUrl = urlFor(MARKER);
  const indexUrl = urlFor(INDEX);
  const files = new Map(build?.files.map((file) => [urlFor(file.path), file]));
  let retired = false;
  let retiringOnActivation = false;
  let repairInFlight: Promise<boolean> | null = null;

  async function ownCacheName(
    allowRetired = true,
    requireCurrent = false
  ): Promise<string | null> {
    if (!(name && indexedDB)) {
      return null;
    }
    return withShellCacheCatalog(
      indexedDB,
      "readonly",
      (catalog, state, floor) => {
        const row = catalog.get(name);
        return row?.stage === "complete" &&
          (allowRetired || row.protocol > floor) &&
          (!(requireCurrent && state.activeBuildId) ||
            state.activeBuildId === build?.id)
          ? (row.byteCache ?? name)
          : null;
      }
    );
  }

  async function completeCache(
    cacheName: string,
    manifest: MuseShellBuild
  ): Promise<boolean> {
    const options = { cacheName };
    const marker = await caches.match(markerUrl, options);
    if ((await marker?.text()) !== manifest.id) {
      return false;
    }
    // Enumerate request keys once. Matching every URL separately would open
    // a Response for every font, image, and chunk before serving even HTML.
    const cache = await caches.open(cacheName);
    const present = new Set((await cache.keys()).map((request) => request.url));
    if (present.size === 0 && indexedDB) {
      // Pruning may have deleted this generation after the marker read.
      // open() then created an empty cache. A reinstall gets a unique name.
      const retained = await withShellCacheCatalog(
        indexedDB,
        "readonly",
        (catalog) => {
          const key = shellCacheKey(manifest.id);
          const row = catalog.get(key);
          return row !== undefined && (row.byteCache ?? key) === cacheName;
        }
      );
      if (!retained) {
        await caches.delete(cacheName);
      }
    }
    return (
      present.has(markerUrl) &&
      manifest.files.every(({ path }) => present.has(urlFor(path)))
    );
  }

  const launchState = indexedDB
    ? createShellLaunchState({
        database: indexedDB,
        build,
        now,
        clientExists: deps.clientExists,
        complete: completeCache,
        deleteCache: (cacheName) => caches.delete(cacheName),
      })
    : null;

  async function ownCompleteCacheName(
    allowRetired = true
  ): Promise<string | null> {
    const cacheName = await ownCacheName(allowRetired);
    if (!(cacheName && build && (await completeCache(cacheName, build)))) {
      return null;
    }
    return (await ownCacheName(allowRetired)) === cacheName ? cacheName : null;
  }

  async function ready(): Promise<boolean> {
    if (build?.liveRevision) {
      return (await liveRevision()) !== undefined;
    }
    return Boolean(await ownCompleteCacheName().catch(() => null));
  }

  async function fill(
    cache: ShellCache,
    id: string,
    repairDeadline?: number
  ): Promise<void> {
    const present = new Set((await cache.keys()).map((request) => request.url));
    const missing = [...files].filter(([url]) => !present.has(url));
    const batch = new AbortController();
    const timer =
      repairDeadline === undefined
        ? undefined
        : setTimeout(() => batch.abort(), repairDeadline);
    let cursor = 0;
    const workers = Array.from(
      { length: Math.min(FETCH_CONCURRENCY, missing.length) },
      async () => {
        try {
          while (!batch.signal.aborted) {
            const item = missing[cursor];
            cursor += 1;
            if (!item) {
              return;
            }
            const [url, file] = item;
            const response = await fetchVerified(deps, file, batch.signal);
            await cache.put(url, response);
          }
        } catch (error) {
          batch.abort(error);
          throw error;
        }
      }
    );
    // Drain all writes before deleting a failed staging cache.
    try {
      await Promise.allSettled(workers);
      batch.signal.throwIfAborted();
      await cache.put(markerUrl, new Response(id));
    } finally {
      clearTimeout(timer);
    }
  }

  async function storeShell(repairDeadline?: number): Promise<void> {
    if (!(name && build)) {
      return;
    }
    if (!(indexedDB && launchState)) {
      throw new Error("Muse shell storage is unavailable");
    }
    if (!isVerifiedShellManifest(build)) {
      throw new Error("Invalid Muse shell manifest");
    }
    function requireCurrentRepair(
      activeBuildId: string | null,
      protocol: number,
      floor: number
    ) {
      if (
        repairDeadline !== undefined &&
        ((activeBuildId && activeBuildId !== build?.id) ||
          (build?.liveRevision && protocol <= floor))
      ) {
        throw new Error("Muse shell repair is no longer current");
      }
    }
    await launchState.reclaim({ stagingOnly: true });
    const installation = await withShellCacheCatalog(
      indexedDB,
      "readwrite",
      (catalog, state, floor) => {
        requireCurrentRepair(state.activeBuildId, MUSE_OFFLINE_PROTOCOL, floor);
        const previous = catalog.get(name);
        if (previous?.stage === "complete") {
          return { byteCache: previous.byteCache ?? name, staging: false };
        }
        if (previous) {
          markCacheForDeletion(catalog, state, name, previous);
        }
        // A later reinstall gets a different cache, even during physical deletion.
        const byteCache = `${name}-g-${crypto.randomUUID()}`;
        catalog.set(name, {
          order: 1,
          protocol: MUSE_OFFLINE_PROTOCOL,
          stage: "staging",
          startedAt: now(),
          byteCache,
        });
        return { byteCache, staging: true };
      }
    );
    const { byteCache, staging } = installation;
    function requireGeneration(
      entry: ShellCacheEntry | undefined,
      activeBuildId: string | null,
      floor: number
    ): ShellCacheEntry {
      if (
        !entry ||
        (entry.byteCache ?? name) !== byteCache ||
        entry.stage !== (staging ? "staging" : "complete")
      ) {
        throw new Error("Muse shell install was superseded");
      }
      requireCurrentRepair(activeBuildId, entry.protocol, floor);
      return entry;
    }
    try {
      const cacheStorage = await caches.open(byteCache);
      if (repairDeadline !== undefined) {
        await withShellCacheCatalog(
          indexedDB,
          "readonly",
          (catalog, state, floor) => {
            requireGeneration(catalog.get(name), state.activeBuildId, floor);
          }
        );
      }
      await fill(cacheStorage, build.id, repairDeadline);
      await withShellCacheCatalog(
        indexedDB,
        "readwrite",
        (catalog, state, floor) => {
          const cache = requireGeneration(
            catalog.get(name),
            state.activeBuildId,
            floor
          );
          cache.stage = "complete";
          cache.manifest = build;
          cache.startedAt = undefined;
          if (repairDeadline === undefined) {
            cache.order =
              Math.max(
                0,
                ...[...catalog.values()].map((entry) => entry.order)
              ) + 1;
            cache.confirmed = false;
          } else if (state.activeBuildId === build.id) {
            cache.confirmed = true;
          }
        }
      );
    } catch (error) {
      if (staging) {
        await withShellCacheCatalog(
          indexedDB,
          "readwrite",
          (catalog, state) => {
            const cache = catalog.get(name);
            if (cache?.byteCache === byteCache) {
              markCacheForDeletion(catalog, state, name, cache);
            } else {
              state.pruning.add(byteCache);
            }
          }
        );
        await launchState.reclaim({ stagingOnly: true });
      }
      throw error;
    }
    await launchState.reclaim({ stagingOnly: true }).catch(() => undefined);
  }

  function install(): Promise<void> {
    return storeShell();
  }

  async function commitRetirement(): Promise<boolean> {
    if (retired) {
      return true;
    }
    if (!indexedDB) {
      return false;
    }
    const record = await readOfflineAdmission(indexedDB);
    const needsRetirement =
      (record?.retiredThroughProtocol ?? 0) < MUSE_OFFLINE_PROTOCOL;
    if (needsRetirement) {
      await retireOfflineAdmission(indexedDB, MUSE_OFFLINE_PROTOCOL);
    }
    retired = true;
    // A restarted retirement worker observes the old floor without pruning a new update.
    if (!(needsRetirement || retiringOnActivation)) {
      return true;
    }
    // A cleanup failure must not undo a committed floor.
    await launchState?.reclaim({ retiring: true }).catch(() => undefined);
    return true;
  }

  function repair(): Promise<boolean> {
    if (!repairInFlight) {
      const work =
        name && build
          ? async () => {
              const allowsRetired = build.liveRevision === undefined;
              const cacheName = await ownCacheName(allowsRetired, true);
              if (cacheName) {
                const cache = await caches.open(cacheName);
                try {
                  if ((await ownCacheName(allowsRetired, true)) !== cacheName) {
                    return false;
                  }
                  await fill(cache, build.id, REPAIR_DEADLINE_MS);
                  if ((await ownCacheName(allowsRetired, true)) !== cacheName) {
                    return false;
                  }
                } finally {
                  const currentGeneration = await ownCacheName(allowsRetired);
                  if (currentGeneration !== cacheName) {
                    await caches.delete(cacheName);
                  }
                }
              } else {
                await storeShell(REPAIR_DEADLINE_MS);
              }
              return await ready();
            }
          : commitRetirement;
      repairInFlight = work()
        .catch(() => false)
        .finally(() => {
          repairInFlight = null;
        });
    }
    return repairInFlight;
  }

  async function activate(): Promise<void> {
    if (!name) {
      retiringOnActivation = true;
      await repair();
      return;
    }
    await launchState?.reclaim({ activating: true });
  }

  function retryPage(): Response {
    return new Response(deps.recoveryPage, {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  async function navigation(request: Request): Promise<Response> {
    if (!build) {
      return (await repair()) ? deps.fetch(request) : retryPage();
    }
    const cached = await ownCompleteCacheName(build.liveRevision === undefined)
      .then((cacheName) =>
        cacheName ? caches.match(indexUrl, { cacheName }) : undefined
      )
      .catch(() => null);
    if (cached) {
      return cached;
    }
    try {
      const { bytes, response } = await fetchBuffered(
        deps,
        request.url,
        (result) =>
          hasExpectedMime(INDEX, result) &&
          result.headers.get(MUSE_SHELL_PROTOCOL_HEADER) ===
            String(MUSE_OFFLINE_PROTOCOL)
      );
      if (new TextDecoder().decode(bytes).includes(PROTOCOL_MARKER)) {
        return response;
      }
    } catch {
      return retryPage();
    }
    return retryPage();
  }

  function unavailableAsset(): Response {
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  async function staticFile(
    url: string,
    file: MuseShellFile,
    cacheNames: readonly string[]
  ): Promise<Response> {
    try {
      for (const cacheName of cacheNames) {
        const response = await caches.match(url, { cacheName });
        if (response) {
          return response;
        }
      }
      // A fetch can outlive the catalog row. Only explicit repair writes bytes.
      return await fetchVerified(deps, file);
    } catch {
      return unavailableAsset();
    }
  }

  async function liveStaticFile(
    request: Request,
    url: URL,
    clientId: string,
    resultingClientId: string
  ): Promise<Response> {
    const own = files.get(url.href);
    const fallback = () =>
      own ? staticFile(url.href, own, []) : deps.fetch(request);
    if (!indexedDB) {
      return unavailableAsset();
    }
    try {
      const route = await withShellCacheCatalog(
        indexedDB,
        "readonly",
        (catalog, state, floor) => {
          const binding =
            state.bindings.get(clientId) ??
            state.bindings.get(resultingClientId);
          if (binding) {
            const key = shellCacheKey(binding.buildId);
            const row = catalog.get(key);
            const file = row?.manifest?.files.find(
              ({ path }) => path === url.pathname
            );
            if (file && row?.stage === "complete" && row.protocol > floor) {
              return { file, names: [row.byteCache ?? key] };
            }
            const shellAsset =
              url.pathname.startsWith("/assets/") ||
              files.has(url.href) ||
              [...catalog.values()].some((candidate) =>
                candidate.manifest?.files.some(
                  ({ path }) => path === url.pathname
                )
              );
            return shellAsset ? null : undefined;
          }
          if (!HASHED_ASSET.test(url.pathname)) {
            const row = name ? catalog.get(name) : undefined;
            return own &&
              name &&
              row?.stage === "complete" &&
              row.protocol > floor
              ? { file: own, names: [row.byteCache ?? name] }
              : undefined;
          }
          let matchedFile: MuseShellFile | undefined;
          const names: string[] = [];
          for (const [key, row] of catalog) {
            if (row.stage !== "complete" || row.protocol <= floor) {
              continue;
            }
            const file = row.manifest?.files.find(
              ({ path }) => path === url.pathname
            );
            if (file) {
              if (matchedFile && matchedFile.digest !== file.digest) {
                return null;
              }
              matchedFile = file;
              names.push(row.byteCache ?? key);
            }
          }
          return matchedFile ? { file: matchedFile, names } : undefined;
        }
      );
      if (route) {
        return staticFile(url.href, route.file, route.names);
      }
      if (route === null) {
        return unavailableAsset();
      }
      return fallback();
    } catch {
      return unavailableAsset();
    }
  }

  function respond(
    request: Request,
    clientId = "",
    resultingClientId = ""
  ): Promise<Response> | null {
    const url = new URL(request.url);
    if (
      url.origin !== origin ||
      request.method !== "GET" ||
      retired ||
      PASSTHROUGH_PATH.test(url.pathname) ||
      url.pathname === MUSE_WORKER_PATH
    ) {
      return null;
    }
    if (request.mode === "navigate") {
      return isMuseNavigation(url.pathname) ? navigation(request) : null;
    }
    if (url.search || url.hash) {
      return null;
    }
    if (build?.liveRevision) {
      return liveStaticFile(request, url, clientId, resultingClientId);
    }
    const file = files.get(url.href);
    return file
      ? ownCacheName()
          .then((cacheName) =>
            staticFile(url.href, file, cacheName ? [cacheName] : [])
          )
          .catch(unavailableAsset)
      : null;
  }

  async function handleLaunchMessage(
    data: unknown,
    clientId: string
  ): Promise<MuseShellLaunchReply> {
    try {
      const reply = await launchState?.message(data, clientId);
      if (
        reply?.ok &&
        isMuseShellObject(data) &&
        (data.action === "release" || data.action === "unbind")
      ) {
        await launchState?.reclaim().catch(() => undefined);
      }
      return reply ?? { ok: false };
    } catch {
      return { ok: false };
    }
  }

  function liveRevision(): Promise<number | undefined> | undefined {
    return launchState?.revision().catch(() => undefined);
  }

  function reclaim(): Promise<void> | undefined {
    return launchState?.reclaim().catch(() => undefined);
  }

  function confirmCandidate(): Promise<number | undefined> | undefined {
    return launchState?.confirmCandidate().catch(() => undefined);
  }

  return {
    install,
    activate,
    respond,
    ready,
    repair,
    handleLaunchMessage,
    liveRevision,
    reclaim,
    confirmCandidate,
  };
}

if (
  typeof ServiceWorkerGlobalScope !== "undefined" &&
  self instanceof ServiceWorkerGlobalScope
) {
  const build = __MUSE_SHELL_BUILD__;
  const worker = createMuseShellWorker(build, {
    origin: self.location.origin,
    indexedDB: self.indexedDB,
    caches: self.caches,
    clientExists: async (id) => Boolean(await self.clients.get(id)),
    fetch: (input, init) => self.fetch(input, init),
    recoveryPage: __MUSE_SHELL_RECOVERY_PAGE__,
  });
  self.addEventListener("install", (event) =>
    event.waitUntil(worker.install())
  );
  self.addEventListener("activate", (event) =>
    event.waitUntil(worker.activate())
  );
  self.addEventListener("fetch", (event) => {
    const response = worker.respond(
      event.request,
      event.clientId,
      event.resultingClientId
    );
    if (response) {
      event.respondWith(response);
    }
  });
  self.addEventListener("message", (event) => {
    const data: unknown = event.data;
    const port = event.ports[0];
    if (!(port && isMuseShellObject(data))) {
      return;
    }
    if (data.type === MUSE_SHELL_LAUNCH) {
      const client = event.source;
      if (client && "id" in client && client.type === "window") {
        const url = new URL(client.url);
        if (
          url.origin === self.location.origin &&
          (url.pathname === INDEX || isMuseNavigation(url.pathname))
        ) {
          event.waitUntil(
            worker
              .handleLaunchMessage(data, client.id)
              .then((reply) => port.postMessage(reply))
          );
          return;
        }
      }
      port.postMessage({ ok: false } satisfies MuseShellLaunchReply);
    }
    if (data.type === MUSE_SHELL_REPAIR) {
      event.waitUntil(
        worker.repair().then((repaired) => port.postMessage({ repaired }))
      );
    }
    if (data.type === MUSE_SHELL_STATUS) {
      const status = async (): Promise<void> => {
        const windows = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        const controlled = new Set(
          (await self.clients.matchAll({ type: "window" })).map(
            (client) => client.id
          )
        );
        const client = event.source;
        const requestingBuild =
          "buildId" in data &&
          data.buildId === build?.id &&
          client &&
          "id" in client
            ? client.id
            : null;
        const olderWindows = windows.some((candidate) => {
          const path = new URL(candidate.url).pathname;
          return (
            (path === INDEX || isMuseNavigation(path)) &&
            candidate.id !== requestingBuild &&
            !controlled.has(candidate.id)
          );
        });
        const waiting = self.registration.waiting;
        const confirming =
          data.candidate === true &&
          waiting?.state === "installed" &&
          (!self.serviceWorker || self.serviceWorker === waiting);
        const launchRevision = confirming
          ? await worker.confirmCandidate()
          : await worker.liveRevision();
        const complete = build?.liveRevision
          ? launchRevision !== undefined
          : await worker.ready();
        port.postMessage({
          buildId: build?.id ?? null,
          complete,
          olderWindows,
          ...(launchRevision === undefined
            ? {}
            : { liveRevision: launchRevision }),
        } satisfies MuseShellStatus);
      };
      event.waitUntil(
        status().then(() => {
          if (build?.liveRevision) {
            return worker.reclaim();
          }
        })
      );
    }
  });
}
