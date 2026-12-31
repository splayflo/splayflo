import { MUSE_OFFLINE_PROTOCOL } from "@/offline/createOfflineAdmission";
import {
  MUSE_SHELL_CACHE_PREFIX,
  type MuseShellBuild,
  type MuseShellLaunchReply,
} from "@/offline/museShellProtocol";
import {
  type ShellCacheEntry,
  type ShellCatalog,
  type ShellLaunchState,
  type ShellReservation,
  withShellCacheCatalog,
} from "./shellCacheCatalog";
import { decodeLaunchRequest } from "./shellLaunch";

// An unused attempt or an affirmative departure has a bounded hold.
export const MUSE_SHELL_HANDOFF_HOLD_MS = 5 * 60_000;
const STAGING_HOLD_MS = 60 * 60_000;
const REFUSED = { ok: false } satisfies MuseShellLaunchReply;
const ACCEPTED = { ok: true } satisfies MuseShellLaunchReply;

type Snapshot = {
  cacheName: string;
  manifest: MuseShellBuild;
};

export function shellCacheKey(id: string): string {
  return `${MUSE_SHELL_CACHE_PREFIX}${id}`;
}

function latestConfirmed(
  catalog: ShellCatalog
): { key: string; order: number } | null {
  let latest: { key: string; order: number } | null = null;
  for (const [key, entry] of catalog) {
    if (
      entry.stage === "complete" &&
      entry.confirmed &&
      entry.order > (latest?.order ?? 0)
    ) {
      latest = { key, order: entry.order };
    }
  }
  return latest;
}

function departureExpiry(
  state: ShellLaunchState,
  reservation: ShellReservation
): number | undefined {
  const owner = reservation.boundClientId;
  return owner
    ? (reservation.departureExpiresAt ?? state.bindings.get(owner)?.expiresAt)
    : reservation.expiresAt;
}

function expireHolds(state: ShellLaunchState, now: number): void {
  for (const [id, reservation] of state.reservations) {
    const expiresAt = departureExpiry(state, reservation);
    if (expiresAt !== undefined && expiresAt <= now) {
      state.reservations.delete(id);
    }
  }
  for (const [id, binding] of state.bindings) {
    if (binding.expiresAt !== undefined && binding.expiresAt <= now) {
      state.bindings.delete(id);
    }
  }
  for (const [id, expiry] of state.canceled) {
    if (expiry <= now) {
      state.canceled.delete(id);
    }
  }
  for (const [id, expiry] of state.departed) {
    if (expiry <= now) {
      state.departed.delete(id);
    }
  }
}

export function markCacheForDeletion(
  catalog: ShellCatalog,
  state: ShellLaunchState,
  key: string,
  entry: ShellCacheEntry
): void {
  catalog.delete(key);
  state.pruning.add(entry.byteCache ?? key);
}

type LaunchDeps = {
  database: IDBFactory;
  build: MuseShellBuild | null;
  now(): number;
  clientExists?(id: string): Promise<boolean>;
  complete(cacheName: string, manifest: MuseShellBuild): Promise<boolean>;
  deleteCache(cacheName: string): Promise<boolean>;
};

export function createShellLaunchState({
  database,
  build,
  now,
  clientExists,
  complete,
  deleteCache,
}: LaunchDeps) {
  function snapshot(
    catalog: ShellCatalog,
    floor: number,
    id: string,
    revision: number
  ): Snapshot | null {
    const key = shellCacheKey(id);
    const row = catalog.get(key);
    if (
      build?.liveRevision !== revision ||
      row?.stage !== "complete" ||
      row.protocol !== MUSE_OFFLINE_PROTOCOL ||
      row.protocol <= floor ||
      row.manifest?.liveRevision !== revision ||
      !row.manifest.launch
    ) {
      return null;
    }
    return { cacheName: row.byteCache ?? key, manifest: row.manifest };
  }

  async function prove<T>(
    ids: readonly string[],
    revision: number,
    mode: "readonly" | "readwrite",
    commit: (
      state: ShellLaunchState,
      matches: readonly Snapshot[],
      catalog: ShellCatalog
    ) => T
  ): Promise<T | null> {
    const snapshots = await withShellCacheCatalog(
      database,
      "readonly",
      (catalog, _, floor) =>
        ids.map((id) => snapshot(catalog, floor, id, revision))
    );
    for (const candidate of snapshots) {
      if (
        !(
          candidate && (await complete(candidate.cacheName, candidate.manifest))
        )
      ) {
        return null;
      }
    }
    // The floor and catalog are rechecked together after the async cache proof.
    return withShellCacheCatalog(database, mode, (catalog, state, floor) => {
      const verified: Snapshot[] = [];
      for (const [index, id] of ids.entries()) {
        const match = snapshot(catalog, floor, id, revision);
        if (!match || match.cacheName !== snapshots[index]?.cacheName) {
          return null;
        }
        verified.push(match);
      }
      return commit(state, verified, catalog);
    });
  }

  async function claimPending(
    attemptId: string,
    buildId: string,
    revision: number,
    clientId: string
  ): Promise<number | "accepted" | null> {
    const previous = clientExists
      ? await withShellCacheCatalog(database, "readonly", (_, state) => {
          const reservation = state.reservations.get(attemptId);
          const id = reservation?.boundClientId;
          return reservation &&
            id &&
            id !== clientId &&
            departureExpiry(state, reservation) === undefined
            ? { id, bindCount: reservation.bindCount }
            : null;
        })
      : null;
    // An absent client can transfer the pending token. Its build binding is
    // retained separately because the document may be in the back-forward cache.
    const departed =
      previous && clientExists && !(await clientExists(previous.id))
        ? previous
        : null;
    return withShellCacheCatalog(
      database,
      "readwrite",
      (catalog, state, floor) => {
        expireHolds(state, now());
        if (state.departed.has(clientId)) {
          return null;
        }
        const reservation = state.reservations.get(attemptId);
        if (!reservation) {
          return state.accepted.get(attemptId) === buildId ? "accepted" : null;
        }
        const { sourceBuildId, targetBuildId, sourceClientId, boundClientId } =
          reservation;
        const bound = state.bindings.get(clientId);
        if (
          sourceClientId === clientId ||
          (sourceBuildId !== buildId && targetBuildId !== buildId) ||
          (bound &&
            (bound.buildId !== buildId || bound.attemptId !== attemptId)) ||
          !snapshot(catalog, floor, sourceBuildId, revision) ||
          !snapshot(catalog, floor, targetBuildId, revision) ||
          (boundClientId &&
            boundClientId !== clientId &&
            departureExpiry(state, reservation) === undefined &&
            !(
              departed?.id === boundClientId &&
              departed.bindCount === reservation.bindCount
            ))
        ) {
          return null;
        }
        reservation.boundClientId = clientId;
        reservation.bindCount = (reservation.bindCount ?? 0) + 1;
        reservation.departureExpiresAt = undefined;
        return reservation.bindCount;
      }
    );
  }

  async function reclaim(
    options: {
      activating?: boolean;
      retiring?: boolean;
      stagingOnly?: boolean;
    } = {}
  ): Promise<void> {
    const pending = await withShellCacheCatalog(
      database,
      "readwrite",
      (catalog, state, floor) => {
        if (options.activating && build) {
          state.activeBuildId = build.id;
          const current = catalog.get(shellCacheKey(build.id));
          if (current?.stage === "complete") {
            current.confirmed = true;
          }
        }
        expireHolds(state, now());
        const protectedKeys = new Set<string>();
        const newest = latestConfirmed(catalog);
        if (newest) {
          protectedKeys.add(newest.key);
        }
        if (state.activeBuildId) {
          protectedKeys.add(shellCacheKey(state.activeBuildId));
        }
        for (const reservation of state.reservations.values()) {
          protectedKeys.add(shellCacheKey(reservation.sourceBuildId));
          protectedKeys.add(shellCacheKey(reservation.targetBuildId));
        }
        // Client enumeration cannot distinguish a closed document from navigation
        // or BFCache. Only an affirmative departure can expire a live binding.
        for (const binding of state.bindings.values()) {
          protectedKeys.add(shellCacheKey(binding.buildId));
        }
        for (const [key, row] of catalog) {
          const withdrawn = options.retiring && row.protocol <= floor;
          const abandoned =
            row.stage === "staging" &&
            (row.startedAt === undefined ||
              row.startedAt + STAGING_HOLD_MS <= now());
          const superseded =
            !options.stagingOnly &&
            row.stage === "complete" &&
            state.activeBuildId !== null &&
            newest !== null &&
            row.order < newest.order &&
            !protectedKeys.has(key);
          if (withdrawn || abandoned || superseded) {
            markCacheForDeletion(catalog, state, key, row);
          }
        }
        for (const [token, id] of state.accepted) {
          if (!catalog.has(shellCacheKey(id))) {
            state.accepted.delete(token);
          }
        }
        return [...state.pruning];
      }
    );
    const deleted: string[] = [];
    for (const cacheName of pending) {
      try {
        await deleteCache(cacheName);
        deleted.push(cacheName);
      } catch {
        // An interrupted deletion stays eligible for another cleanup pass.
      }
    }
    if (deleted.length > 0) {
      await withShellCacheCatalog(database, "readwrite", (_, state) => {
        for (const cacheName of deleted) {
          state.pruning.delete(cacheName);
        }
      });
    }
  }

  async function message(
    data: unknown,
    clientId: string
  ): Promise<MuseShellLaunchReply> {
    const request = decodeLaunchRequest(data);
    const revision = build?.liveRevision;
    if (!(request && build && revision && clientId)) {
      return REFUSED;
    }
    const { action } = request;
    if (action === "release" || action === "unbind") {
      const released = await withShellCacheCatalog(
        database,
        "readwrite",
        (catalog, state, floor) => {
          expireHolds(state, now());
          if (action === "unbind") {
            const expiresAt = now() + MUSE_SHELL_HANDOFF_HOLD_MS;
            state.departed.set(clientId, expiresAt);
            const binding = state.bindings.get(clientId);
            if (binding && binding.expiresAt === undefined) {
              binding.expiresAt = expiresAt;
            }
            for (const reservation of state.reservations.values()) {
              if (
                reservation.boundClientId === clientId &&
                reservation.departureExpiresAt === undefined
              ) {
                reservation.departureExpiresAt = expiresAt;
              }
            }
            return true;
          }
          const reservation = state.reservations.get(request.attemptId);
          const binding = state.bindings.get(clientId);
          if (
            request.outcome === "complete" &&
            (!binding ||
              binding.expiresAt !== undefined ||
              !snapshot(catalog, floor, binding.buildId, revision))
          ) {
            return false;
          }
          if (!reservation) {
            const accepted = state.accepted.get(request.attemptId);
            if (accepted) {
              return (
                request.outcome === "complete" &&
                binding?.attemptId === request.attemptId &&
                binding.buildId === accepted
              );
            }
            if (request.outcome === "cancel") {
              state.canceled.set(
                request.attemptId,
                now() + MUSE_SHELL_HANDOFF_HOLD_MS
              );
              return true;
            }
            return false;
          }
          const ownsClaim =
            reservation.boundClientId === clientId &&
            departureExpiry(state, reservation) === undefined;
          const ownsUnused =
            !reservation.boundClientId &&
            reservation.sourceClientId === clientId;
          const canRelease =
            request.outcome === "cancel"
              ? ownsClaim || ownsUnused
              : ownsClaim && binding?.attemptId === request.attemptId;
          if (!canRelease) {
            return false;
          }
          state.reservations.delete(request.attemptId);
          if (request.outcome === "complete" && binding) {
            state.accepted.set(request.attemptId, binding.buildId);
          } else {
            state.canceled.set(
              request.attemptId,
              now() + MUSE_SHELL_HANDOFF_HOLD_MS
            );
          }
          return true;
        }
      );
      return released ? ACCEPTED : REFUSED;
    }
    if (action === "bind") {
      const { buildId, liveRevision, attemptId } = request;
      if (attemptId === undefined && buildId !== build.id) {
        return REFUSED;
      }
      const claim =
        attemptId === undefined
          ? "default"
          : await claimPending(attemptId, buildId, liveRevision, clientId);
      if (claim === null) {
        return REFUSED;
      }
      return (
        (await prove(
          [buildId],
          liveRevision,
          "readwrite",
          (state, [selected]) => {
            expireHolds(state, now());
            const launch = selected?.manifest.launch;
            const bound = state.bindings.get(clientId);
            if (
              !launch ||
              state.departed.has(clientId) ||
              (bound &&
                (bound.buildId !== buildId || bound.attemptId !== attemptId))
            ) {
              return REFUSED;
            }
            if (attemptId !== undefined) {
              const reservation = state.reservations.get(attemptId);
              const ownsExactClaim =
                typeof claim === "number" &&
                reservation?.boundClientId === clientId &&
                reservation.bindCount === claim &&
                departureExpiry(state, reservation) === undefined;
              if (
                !(
                  ownsExactClaim ||
                  (claim === "accepted" &&
                    state.accepted.get(attemptId) === buildId)
                )
              ) {
                return REFUSED;
              }
            }
            state.bindings.set(clientId, { buildId, attemptId });
            return { ok: true, buildId, launch } satisfies MuseShellLaunchReply;
          }
        )) ?? REFUSED
      );
    }
    const { sourceBuildId, targetBuildId, liveRevision } = request;
    const mode = action === "reserve" ? "readwrite" : "readonly";
    return (
      (await prove(
        [sourceBuildId, targetBuildId],
        liveRevision,
        mode,
        (state, _, catalog) => {
          const binding = state.bindings.get(clientId);
          const current = binding?.buildId ?? build.id;
          if (current !== sourceBuildId || binding?.expiresAt !== undefined) {
            return REFUSED;
          }
          if (action === "reserve") {
            expireHolds(state, now());
            if (
              state.canceled.has(request.attemptId) ||
              state.accepted.has(request.attemptId)
            ) {
              return REFUSED;
            }
            const existing = state.reservations.get(request.attemptId);
            if (existing) {
              return existing.sourceClientId === clientId &&
                existing.sourceBuildId === sourceBuildId &&
                existing.targetBuildId === targetBuildId
                ? ACCEPTED
                : REFUSED;
            }
          }
          const target = latestConfirmed(catalog);
          if (!target || target.key !== shellCacheKey(targetBuildId)) {
            return REFUSED;
          }
          if (action === "reserve") {
            // The browser can expose a newly installed worker as waiting
            // before any tab confirms it. Its complete row is written before
            // install settles. The same transaction serializes this check
            // with that write and the new hold.
            if (
              [...catalog.values()].some(
                (entry) =>
                  entry.stage === "complete" && entry.order > target.order
              ) ||
              [...state.reservations.values()].some(
                (hold) => hold.sourceClientId === clientId
              )
            ) {
              return REFUSED;
            }
            state.reservations.set(request.attemptId, {
              sourceBuildId,
              targetBuildId,
              sourceClientId: clientId,
              expiresAt: now() + MUSE_SHELL_HANDOFF_HOLD_MS,
            });
          }
          return ACCEPTED;
        }
      )) ?? REFUSED
    );
  }

  async function revision(): Promise<number | undefined> {
    if (!build?.liveRevision) {
      return;
    }
    return (
      (await prove(
        [build.id],
        build.liveRevision,
        "readonly",
        () => build.liveRevision
      )) ?? undefined
    );
  }

  async function confirmCandidate(): Promise<number | undefined> {
    const revision = build?.liveRevision;
    if (!(build && revision)) {
      return;
    }
    const key = shellCacheKey(build.id);
    return (
      (await prove([build.id], revision, "readwrite", (_, __, catalog) => {
        const entry = catalog.get(key);
        if (entry && entry.order >= (latestConfirmed(catalog)?.order ?? 0)) {
          entry.confirmed = true;
          return revision;
        }
        return undefined;
      })) ?? undefined
    );
  }

  return { message, reclaim, revision, confirmCandidate };
}
