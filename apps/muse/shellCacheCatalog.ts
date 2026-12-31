import {
  ADMISSION_RECORD_KEY,
  decodeOfflineAdmissionRecord,
  OFFLINE_ADMISSION_STORE,
  OFFLINE_SHELLS_STORE,
  openOfflineDatabase,
} from "@/offline/createOfflineAdmission";
import {
  isMuseShellBuildId,
  isMuseShellObject,
  isMuseShellRevision,
  MUSE_SHELL_CACHE_PREFIX,
  type MuseShellBuild,
} from "@/offline/museShellProtocol";
import { isVerifiedShellManifest } from "./shellLaunch";

export type ShellCacheEntry = {
  order: number;
  protocol: number;
  stage: "staging" | "complete";
  startedAt?: number;
  confirmed?: boolean;
  byteCache?: string;
  manifest?: MuseShellBuild;
};
export type ShellCatalog = Map<string, ShellCacheEntry>;

export type ShellReservation = {
  sourceBuildId: string;
  targetBuildId: string;
  sourceClientId: string;
  expiresAt: number;
  // The destination can claim recovery before its cache can be bound.
  boundClientId?: string;
  bindCount?: number;
  departureExpiresAt?: number;
};

export type ShellBinding = {
  buildId: string;
  attemptId?: string;
  expiresAt?: number;
};

export type ShellLaunchState = {
  activeBuildId: string | null;
  reservations: Map<string, ShellReservation>;
  bindings: Map<string, ShellBinding>;
  departed: Map<string, number>;
  accepted: Map<string, string>;
  canceled: Map<string, number>;
  pruning: Set<string>;
};

const CATALOG_KEY = "shell-cache-catalog";
const LAUNCH_KEY = "shell-launch-state";

function isCacheName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.startsWith(MUSE_SHELL_CACHE_PREFIX) &&
    /^[a-z0-9-]+$/.test(name.slice(MUSE_SHELL_CACHE_PREFIX.length))
  );
}

function decodeCatalog(value: unknown): ShellCatalog {
  if (value === undefined) {
    return new Map();
  }
  if (!(value instanceof Map)) {
    throw new Error("Unreadable Muse shell cache catalog");
  }
  const result: ShellCatalog = new Map();
  for (const entry of value) {
    const [name, cache]: [unknown, unknown] = entry;
    if (
      !(
        isCacheName(name) &&
        isMuseShellObject(cache) &&
        isMuseShellRevision(cache.order) &&
        isMuseShellRevision(cache.protocol)
      ) ||
      (cache.stage !== "staging" && cache.stage !== "complete") ||
      (cache.startedAt !== undefined &&
        !isMuseShellRevision(cache.startedAt)) ||
      (cache.confirmed !== undefined && typeof cache.confirmed !== "boolean") ||
      (cache.byteCache !== undefined &&
        !(
          isCacheName(cache.byteCache) &&
          cache.byteCache.startsWith(`${name}-g-`)
        )) ||
      (cache.manifest !== undefined &&
        (!isVerifiedShellManifest(cache.manifest) ||
          name !== `${MUSE_SHELL_CACHE_PREFIX}${cache.manifest.id}`))
    ) {
      throw new Error("Unreadable Muse shell cache catalog entry");
    }
    result.set(name, {
      order: cache.order,
      protocol: cache.protocol,
      stage: cache.stage,
      startedAt: cache.startedAt,
      confirmed: cache.confirmed,
      byteCache: cache.byteCache,
      manifest: cache.manifest,
    });
  }
  return result;
}

function decodeLaunchState(value: unknown): ShellLaunchState {
  if (value === undefined) {
    return {
      activeBuildId: null,
      reservations: new Map(),
      bindings: new Map(),
      departed: new Map(),
      accepted: new Map(),
      canceled: new Map(),
      pruning: new Set(),
    };
  }
  if (
    !(
      isMuseShellObject(value) &&
      (value.activeBuildId === null ||
        isMuseShellBuildId(value.activeBuildId)) &&
      value.reservations instanceof Map &&
      value.bindings instanceof Map &&
      value.canceled instanceof Map &&
      value.pruning instanceof Set
    ) ||
    (value.accepted !== undefined && !(value.accepted instanceof Map)) ||
    (value.departed !== undefined && !(value.departed instanceof Map))
  ) {
    throw new Error("Unreadable Muse shell launch state");
  }
  const state: ShellLaunchState = {
    activeBuildId: value.activeBuildId,
    reservations: new Map(),
    bindings: new Map(),
    departed: new Map(),
    accepted: new Map(),
    canceled: new Map(),
    pruning: new Set(),
  };
  for (const [id, reservation] of value.reservations) {
    if (
      !(
        isMuseShellBuildId(id) &&
        isMuseShellObject(reservation) &&
        isMuseShellBuildId(reservation.sourceBuildId) &&
        isMuseShellBuildId(reservation.targetBuildId)
      ) ||
      typeof reservation.sourceClientId !== "string" ||
      !isMuseShellRevision(reservation.expiresAt) ||
      (reservation.bindCount !== undefined &&
        !isMuseShellRevision(reservation.bindCount)) ||
      (reservation.departureExpiresAt !== undefined &&
        !isMuseShellRevision(reservation.departureExpiresAt)) ||
      (reservation.boundClientId !== undefined &&
        typeof reservation.boundClientId !== "string")
    ) {
      throw new Error("Unreadable Muse shell reservation");
    }
    state.reservations.set(id, {
      sourceBuildId: reservation.sourceBuildId,
      targetBuildId: reservation.targetBuildId,
      sourceClientId: reservation.sourceClientId,
      expiresAt: reservation.expiresAt,
      boundClientId: reservation.boundClientId,
      bindCount: reservation.bindCount,
      departureExpiresAt: reservation.departureExpiresAt,
    });
  }
  if (value.departed instanceof Map) {
    for (const [id, expiry] of value.departed) {
      if (typeof id !== "string" || !isMuseShellRevision(expiry)) {
        throw new Error("Unreadable Muse shell departure");
      }
      state.departed.set(id, expiry);
    }
  }
  for (const [id, expiry] of value.canceled) {
    if (!(isMuseShellBuildId(id) && isMuseShellRevision(expiry))) {
      throw new Error("Unreadable Muse shell cancellation");
    }
    state.canceled.set(id, expiry);
  }
  for (const [id, binding] of value.bindings) {
    if (
      typeof id !== "string" ||
      !isMuseShellObject(binding) ||
      !isMuseShellBuildId(binding.buildId) ||
      (binding.attemptId !== undefined &&
        !isMuseShellBuildId(binding.attemptId)) ||
      (binding.expiresAt !== undefined &&
        !isMuseShellRevision(binding.expiresAt))
    ) {
      throw new Error("Unreadable Muse shell document binding");
    }
    state.bindings.set(id, {
      buildId: binding.buildId,
      attemptId: binding.attemptId,
      expiresAt: binding.expiresAt,
    });
  }
  if (value.accepted instanceof Map) {
    for (const [id, buildId] of value.accepted) {
      if (!(isMuseShellBuildId(id) && isMuseShellBuildId(buildId))) {
        throw new Error("Unreadable Muse shell acceptance");
      }
      state.accepted.set(id, buildId);
    }
  }
  for (const cacheName of value.pruning) {
    if (!isCacheName(cacheName)) {
      throw new Error("Unreadable Muse shell deletion");
    }
    state.pruning.add(cacheName);
  }
  return state;
}

export async function withShellCacheCatalog<T>(
  indexedDB: IDBFactory,
  mode: "readonly" | "readwrite",
  change: (
    catalog: ShellCatalog,
    launch: ShellLaunchState,
    retirementFloor: number
  ) => T
): Promise<T> {
  const db = await openOfflineDatabase(indexedDB);
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(
        [OFFLINE_SHELLS_STORE, OFFLINE_ADMISSION_STORE],
        mode,
        { durability: mode === "readwrite" ? "strict" : "default" }
      );
      const store = transaction.objectStore(OFFLINE_SHELLS_STORE);
      const catalogRequest = store.get(CATALOG_KEY);
      const launchRequest = store.get(LAUNCH_KEY);
      const admissionRequest = transaction
        .objectStore(OFFLINE_ADMISSION_STORE)
        .get(ADMISSION_RECORD_KEY);
      let result: { value: T } | undefined;
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Muse shell catalog aborted"));
      transaction.oncomplete = () => {
        if (result) {
          resolve(result.value);
        } else {
          reject(new Error("Muse shell catalog was not read"));
        }
      };
      // Requests within this transaction finish in issue order.
      admissionRequest.onsuccess = () => {
        try {
          const catalog = decodeCatalog(catalogRequest.result);
          const launch = decodeLaunchState(launchRequest.result);
          const floor =
            decodeOfflineAdmissionRecord(admissionRequest.result)
              ?.retiredThroughProtocol ?? 0;
          result = { value: change(catalog, launch, floor) };
          if (mode === "readwrite") {
            store.put(catalog, CATALOG_KEY);
            store.put(launch, LAUNCH_KEY);
          }
        } catch (error) {
          reject(error);
          transaction.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}
