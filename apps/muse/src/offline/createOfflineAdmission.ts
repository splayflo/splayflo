import type {
  EligibleOfflineAdmission,
  OfflineAdmissionMarker,
  OfflineAdmissionProbe,
  OfflineAdmissionRecord,
  OfflineAdmissionRevocation,
  OfflineAdmissionState,
  OfflineScope,
  OfflineSignOutOperation,
  OfflineSignOutResult,
  OfflineSignOutSettlement,
} from "./types";

export const MUSE_OFFLINE_PROTOCOL = 1;

const OFFLINE_DATABASE = "muse-offline";
const OFFLINE_DATABASE_VERSION = 1;
export const OFFLINE_ADMISSION_STORE = "admission";
export const OFFLINE_SHELLS_STORE = "shells";
export const ADMISSION_RECORD_KEY = "admission";
export const OFFLINE_ADMISSION_KEY = "muse:offline-admission";
export const OFFLINE_PROOF_LOCK = "muse:offline-proof";
const OFFLINE_SIGN_OUT_LOCK = "muse:offline-sign-out";

const UNSUPPORTED_RECORD = "Unreadable Muse offline admission record";

type MarkerStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

type OfflineLocks = {
  request<T>(
    name: string,
    options: LockOptions,
    callback: (lock: unknown) => T | Promise<T>
  ): Promise<T>;
};

type AdmissionDeps = {
  indexedDB: IDBFactory | null;
  storage: MarkerStorage | null;
  locks: OfflineLocks | null;
};

type LockResult<T> =
  | { kind: "complete"; value: T }
  | { kind: "busy" }
  | { kind: "unavailable" };

type SignOutState = Extract<OfflineAdmissionState, { kind: "signing-out" }>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isToken(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isScope(value: unknown): value is OfflineScope {
  return (
    isObject(value) &&
    isToken(value.personId) &&
    isToken(value.world) &&
    isToken(value.storeId)
  );
}

function decodeState(value: unknown): OfflineAdmissionState {
  if (isObject(value)) {
    switch (value.kind) {
      case "eligible":
        if (
          isScope(value.scope) &&
          isPositiveInteger(value.protocol) &&
          isToken(value.markerToken)
        ) {
          const { personId, world, storeId } = value.scope;
          return {
            kind: "eligible",
            scope: { personId, world, storeId },
            protocol: value.protocol,
            markerToken: value.markerToken,
          };
        }
        break;
      case "blocked":
        if (
          value.reason === "setup" ||
          value.reason === "identity" ||
          value.reason === "uncertain-sign-out"
        ) {
          return { kind: "blocked", reason: value.reason };
        }
        break;
      case "signing-out":
        if (
          isToken(value.operationId) &&
          typeof value.mayHaveDispatched === "boolean"
        ) {
          return {
            kind: "signing-out",
            operationId: value.operationId,
            mayHaveDispatched: value.mayHaveDispatched,
          };
        }
        break;
      default:
        break;
    }
  }
  throw new Error(UNSUPPORTED_RECORD);
}

export function decodeOfflineAdmissionRecord(
  value: unknown
): OfflineAdmissionRecord | null {
  if (value === undefined) {
    return null;
  }
  if (
    !isObject(value) ||
    value.version !== 1 ||
    !isPositiveInteger(value.revision) ||
    (value.retiredThroughProtocol !== null &&
      !isPositiveInteger(value.retiredThroughProtocol))
  ) {
    throw new Error(UNSUPPORTED_RECORD);
  }
  return {
    version: 1,
    revision: value.revision,
    retiredThroughProtocol: value.retiredThroughProtocol,
    state: decodeState(value.state),
  };
}

function decodeMarker(raw: string | null): OfflineAdmissionMarker | null {
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!(isObject(value) && isToken(value.token))) {
      return null;
    }
    if (value.kind === "preparing") {
      return { kind: "preparing", token: value.token };
    }
    if (value.kind === "eligible" && isPositiveInteger(value.revision)) {
      return { kind: "eligible", token: value.token, revision: value.revision };
    }
  } catch {
    return null;
  }
  return null;
}

/** Shared with the shell worker and the retirement bootstrap. */
export function openOfflineDatabase(
  indexedDB: IDBFactory
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OFFLINE_DATABASE, OFFLINE_DATABASE_VERSION);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Muse offline database is blocked"));
    };
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort();
        return;
      }
      request.result.createObjectStore(OFFLINE_ADMISSION_STORE);
      request.result.createObjectStore(OFFLINE_SHELLS_STORE);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function transactAdmission<T>(
  indexedDB: IDBFactory | null,
  mode: "readonly" | "readwrite",
  run: (record: OfflineAdmissionRecord | null, store: IDBObjectStore) => T
): Promise<T> {
  if (indexedDB === null) {
    throw new Error("Muse offline database is unavailable");
  }
  const db = await openOfflineDatabase(indexedDB);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_ADMISSION_STORE, mode, {
        durability: mode === "readwrite" ? "strict" : "default",
      });
      let result: { value: T } | undefined;
      let failure: unknown;
      tx.onabort = () =>
        reject(
          failure ?? tx.error ?? new Error("Muse offline transaction aborted")
        );
      tx.oncomplete = () => {
        if (result === undefined) {
          reject(new Error(UNSUPPORTED_RECORD));
          return;
        }
        resolve(result.value);
      };
      const store = tx.objectStore(OFFLINE_ADMISSION_STORE);
      const request = store.get(ADMISSION_RECORD_KEY);
      request.onsuccess = () => {
        try {
          const stored: unknown = request.result;
          result = { value: run(decodeOfflineAdmissionRecord(stored), store) };
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

/** Null means the row is absent. Read failures and unsupported rows reject. */
export function readOfflineAdmission(
  indexedDB: IDBFactory | null
): Promise<OfflineAdmissionRecord | null> {
  return transactAdmission(indexedDB, "readonly", (record) => record);
}

function writeNextRecord<S extends OfflineAdmissionState>(
  store: IDBObjectStore,
  current: OfflineAdmissionRecord | null,
  state: S,
  retiredThroughProtocol = current?.retiredThroughProtocol ?? null
): OfflineAdmissionRecord & { state: S } {
  const revision = (current?.revision ?? 0) + 1;
  if (!isPositiveInteger(revision)) {
    throw new Error("Muse offline admission revision is exhausted");
  }
  const next: OfflineAdmissionRecord & { state: S } = {
    version: 1,
    revision,
    retiredThroughProtocol,
    state,
  };
  store.put(next, ADMISSION_RECORD_KEY);
  return next;
}

/** The worker has no localStorage. Its durable floor invalidates older grants on its own. */
export function retireOfflineAdmission(
  indexedDB: IDBFactory,
  protocol: number
): Promise<OfflineAdmissionRecord> {
  if (!isPositiveInteger(protocol)) {
    return Promise.reject(
      new Error("Invalid Muse offline retirement protocol")
    );
  }
  return transactAdmission(indexedDB, "readwrite", (current, store) => {
    if (
      current?.retiredThroughProtocol &&
      current.retiredThroughProtocol >= protocol
    ) {
      return current;
    }
    return writeNextRecord(
      store,
      current,
      current?.state ?? { kind: "blocked", reason: "setup" },
      protocol
    );
  });
}

function eligibleFor(
  record: OfflineAdmissionRecord | null,
  marker: OfflineAdmissionMarker | null,
  protocol: number
): EligibleOfflineAdmission | null {
  if (
    record?.state.kind !== "eligible" ||
    marker?.kind !== "eligible" ||
    marker.revision !== record.revision ||
    marker.token !== record.state.markerToken ||
    protocol < record.state.protocol ||
    protocol <= (record.retiredThroughProtocol ?? 0) ||
    record.state.protocol <= (record.retiredThroughProtocol ?? 0)
  ) {
    return null;
  }
  return { ...record, state: record.state };
}

/** The token binds an ineligible reservation to the last committed revision. */
function preparationPrefix(revision: number): string {
  return `${revision}:`;
}

function newerGrant(
  record: OfflineAdmissionRecord | null,
  protocol: number
): boolean {
  return record?.state.kind === "eligible" && record.state.protocol > protocol;
}

function sameScope(left: OfflineScope, right: OfflineScope): boolean {
  return (
    left.personId === right.personId &&
    left.world === right.world &&
    left.storeId === right.storeId
  );
}

async function withLock<T>(
  locks: OfflineLocks | null,
  name: string,
  options: LockOptions & { mode: LockMode },
  run: () => Promise<T>
): Promise<LockResult<T>> {
  if (locks === null) {
    return { kind: "unavailable" };
  }
  try {
    return await locks.request<LockResult<T>>(name, options, async (lock) => {
      if (lock === null) {
        return { kind: "busy" };
      }
      if (!isObject(lock) || lock.name !== name || lock.mode !== options.mode) {
        return { kind: "unavailable" };
      }
      return { kind: "complete", value: await run() };
    });
  } catch {
    return { kind: "unavailable" };
  }
}

export function createOfflineAdmission({
  indexedDB,
  storage,
  locks,
}: AdmissionDeps) {
  let lossEpoch = 0;
  let revocationPending = false;

  const withProof = async <T>(run: () => Promise<T>): Promise<T> => {
    const result = await withLock(
      locks,
      OFFLINE_PROOF_LOCK,
      { mode: "exclusive" },
      run
    );
    if (result.kind !== "complete") {
      throw new Error("Muse offline proof lock or storage is unavailable");
    }
    return result.value;
  };

  const checkSettled = <T>(run: () => Promise<T>): Promise<LockResult<T>> =>
    withLock(
      locks,
      OFFLINE_SIGN_OUT_LOCK,
      { mode: "shared", ifAvailable: true },
      () => withProof(run)
    );

  const readMarker = (): string | null => {
    if (storage === null) {
      throw new Error("Muse offline marker storage is unavailable");
    }
    return storage.getItem(OFFLINE_ADMISSION_KEY);
  };

  const writeMarker = (marker: OfflineAdmissionMarker): string => {
    const raw = JSON.stringify(marker);
    storage?.setItem(OFFLINE_ADMISSION_KEY, raw);
    if (readMarker() !== raw) {
      throw new Error("Muse offline marker was not saved");
    }
    return raw;
  };

  const removeMarker = (): boolean => {
    try {
      storage?.removeItem(OFFLINE_ADMISSION_KEY);
      return readMarker() === null;
    } catch {
      return false;
    }
  };

  const matchesProbe = (
    probe: Extract<OfflineAdmissionProbe, { kind: "captured" }>,
    record: OfflineAdmissionRecord | null
  ): boolean =>
    !revocationPending &&
    probe.lossEpoch === lossEpoch &&
    record?.state.kind !== "signing-out" &&
    probe.revision === (record?.revision ?? 0) &&
    probe.marker === readMarker();

  return {
    /** Reserve before the network probe. Both locks are released before it starts. */
    async captureProbe({
      prepare,
    }: {
      prepare?: number;
    } = {}): Promise<OfflineAdmissionProbe> {
      const result = await checkSettled<OfflineAdmissionProbe>(async () => {
        const record = await readOfflineAdmission(indexedDB);
        if (revocationPending || record?.state.kind === "signing-out") {
          return { kind: "unsettled" };
        }
        const revision = record?.revision ?? 0;
        let raw = readMarker();
        let preparedFrom: string | null | undefined;
        const marker = decodeMarker(raw);
        if (
          isPositiveInteger(prepare) &&
          prepare > (record?.retiredThroughProtocol ?? 0) &&
          !newerGrant(record, prepare) &&
          !(
            record?.state.kind === "blocked" &&
            record.state.reason === "uncertain-sign-out"
          ) &&
          eligibleFor(record, marker, prepare) === null &&
          !(
            marker?.kind === "preparing" &&
            marker.token.startsWith(preparationPrefix(revision))
          )
        ) {
          preparedFrom = raw;
          raw = writeMarker({
            kind: "preparing",
            token: preparationPrefix(revision) + crypto.randomUUID(),
          });
        }
        return {
          kind: "captured",
          marker: raw,
          revision,
          lossEpoch,
          ...(preparedFrom === undefined ? {} : { preparedFrom }),
        };
      });
      if (result.kind === "complete") {
        return result.value;
      }
      return {
        kind:
          result.kind === "busy" || revocationPending
            ? "unsettled"
            : "unavailable",
      };
    },

    async isCurrentProbe(probe: OfflineAdmissionProbe): Promise<boolean> {
      if (probe.kind !== "captured") {
        return false;
      }
      const result = await checkSettled(async () =>
        matchesProbe(probe, await readOfflineAdmission(indexedDB))
      );
      return result.kind === "complete" && result.value;
    },

    /** The caller supplies the scope after fresh identity and readable-copy checks. */
    async commitEligible(
      probe: OfflineAdmissionProbe,
      scope: OfflineScope,
      protocol: number,
      signal?: AbortSignal
    ): Promise<EligibleOfflineAdmission | null> {
      if (
        signal?.aborted ||
        probe.kind !== "captured" ||
        !isScope(scope) ||
        !isPositiveInteger(protocol)
      ) {
        return null;
      }
      const marker = decodeMarker(probe.marker);
      if (
        marker === null ||
        (marker.kind === "preparing" &&
          !marker.token.startsWith(preparationPrefix(probe.revision)))
      ) {
        return null;
      }
      const result = await checkSettled(async () => {
        const grant = await transactAdmission(
          indexedDB,
          "readwrite",
          (record, store) => {
            if (
              signal?.aborted ||
              !matchesProbe(probe, record) ||
              protocol <= (record?.retiredThroughProtocol ?? 0) ||
              newerGrant(record, protocol) ||
              (record?.state.kind === "blocked" &&
                record.state.reason === "uncertain-sign-out")
            ) {
              return null;
            }
            if (marker.kind === "eligible") {
              const previous = eligibleFor(record, marker, protocol);
              if (
                previous === null ||
                previous.state.scope.personId !== scope.personId
              ) {
                return null;
              }
              if (
                sameScope(previous.state.scope, scope) &&
                previous.state.protocol === protocol
              ) {
                return previous;
              }
            }
            return writeNextRecord(store, record, {
              kind: "eligible",
              scope: {
                personId: scope.personId,
                world: scope.world,
                storeId: scope.storeId,
              },
              protocol,
              markerToken: marker.token,
            });
          }
        );
        if (
          grant === null ||
          signal?.aborted ||
          revocationPending ||
          probe.lossEpoch !== lossEpoch ||
          probe.marker !== readMarker()
        ) {
          return null;
        }
        if (marker.kind !== "eligible" || grant.revision !== marker.revision) {
          writeMarker({
            kind: "eligible",
            token: marker.token,
            revision: grant.revision,
          });
        }
        return grant;
      });
      return result.kind === "complete" ? result.value : null;
    },

    /** The person ID comes from the validated muse:person label. */
    async readEligible(
      protocol: number,
      personId: string
    ): Promise<EligibleOfflineAdmission | null> {
      if (!isPositiveInteger(protocol) || revocationPending) {
        return null;
      }
      const result = await checkSettled(async () => {
        const raw = readMarker();
        const marker = decodeMarker(raw);
        if (marker?.kind !== "eligible") {
          return null;
        }
        const grant = eligibleFor(
          await readOfflineAdmission(indexedDB),
          marker,
          protocol
        );
        return !revocationPending &&
          raw === readMarker() &&
          grant?.state.scope.personId === personId
          ? grant
          : null;
      });
      return result.kind === "complete" ? result.value : null;
    },

    /** Mask and notify peers before calling. Retry revocation if neither proof changed. */
    async invalidate({
      reason = "identity",
    }: {
      reason?: "identity" | "signed-out";
    } = {}): Promise<OfflineAdmissionRevocation> {
      const epoch = ++lossEpoch;
      revocationPending = true;
      let markerRemoved = false;
      let recordBlocked = false;
      try {
        await withProof(async () => {
          markerRemoved = removeMarker();
          await transactAdmission(indexedDB, "readwrite", (record, store) => {
            const state = record?.state;
            const next =
              state?.kind === "signing-out" ||
              (reason !== "signed-out" &&
                state?.kind === "blocked" &&
                state.reason === "uncertain-sign-out")
                ? state
                : ({
                    kind: "blocked",
                    reason: "identity",
                  } satisfies OfflineAdmissionState);
            writeNextRecord(store, record, next);
          });
          recordBlocked = true;
        });
      } catch {
        // Either durable proof is sufficient to keep the next process closed.
        try {
          markerRemoved ||= readMarker() === null;
        } catch {
          // Unreadable storage cannot confirm an absent marker.
        }
      }
      if (epoch === lossEpoch && (markerRemoved || recordBlocked)) {
        revocationPending = false;
      }
      return { markerRemoved, recordBlocked };
    },

    withSignOut: <T>(run: (operation: OfflineSignOutOperation) => Promise<T>) =>
      runSignOut(false, run),

    recoverSignOut: <T>(
      run: (operation: OfflineSignOutOperation) => Promise<T>
    ) => runSignOut(true, run),
  };

  async function runSignOut<T>(
    recovery: boolean,
    run: (operation: OfflineSignOutOperation) => Promise<T>
  ): Promise<OfflineSignOutResult<T>> {
    const result = await withLock(
      locks,
      OFFLINE_SIGN_OUT_LOCK,
      { mode: "exclusive", ifAvailable: true },
      async (): Promise<OfflineSignOutResult<T>> => {
        const operation = await withProof(async () => {
          if (recovery) {
            const record = await readOfflineAdmission(indexedDB);
            return record?.state.kind === "signing-out" ? record.state : null;
          }
          removeMarker();
          return transactAdmission(
            indexedDB,
            "readwrite",
            (record, store): SignOutState | null => {
              if (record?.state.kind === "signing-out") {
                return null;
              }
              const state: SignOutState = {
                kind: "signing-out",
                operationId: crypto.randomUUID(),
                mayHaveDispatched:
                  record?.state.kind === "blocked" &&
                  record.state.reason === "uncertain-sign-out",
              };
              writeNextRecord(store, record, state);
              return state;
            }
          );
        });
        if (operation === null) {
          return { kind: recovery ? "no-operation" : "busy" };
        }

        let owned = true;
        let settled = false;
        let dispatched = recovery && operation.mayHaveDispatched;
        const transition = async (
          settlement?: OfflineSignOutSettlement
        ): Promise<boolean> => {
          try {
            return await withProof(async () => {
              const changed = await transactAdmission(
                indexedDB,
                "readwrite",
                (record, store) => {
                  const state = record?.state;
                  if (
                    !owned ||
                    settled ||
                    state?.kind !== "signing-out" ||
                    state.operationId !== operation.operationId
                  ) {
                    return false;
                  }
                  if (settlement === undefined) {
                    if (dispatched) {
                      return false;
                    }
                    if (!state.mayHaveDispatched) {
                      writeNextRecord(store, record, {
                        ...state,
                        mayHaveDispatched: true,
                      });
                    }
                    return true;
                  }
                  if (
                    (settlement === "canceled" && dispatched) ||
                    (settlement === "uncertain" && !state.mayHaveDispatched)
                  ) {
                    return false;
                  }
                  writeNextRecord(store, record, {
                    kind: "blocked",
                    reason:
                      settlement !== "confirmed" && state.mayHaveDispatched
                        ? "uncertain-sign-out"
                        : "identity",
                  });
                  return true;
                }
              );
              if (changed) {
                if (settlement === undefined) {
                  dispatched = true;
                } else {
                  settled = true;
                }
              }
              return changed;
            });
          } catch {
            return false;
          }
        };

        try {
          const value = await run({
            operationId: operation.operationId,
            get mayHaveDispatched() {
              return operation.mayHaveDispatched || dispatched;
            },
            markDispatched: () => transition(),
            settle: transition,
          });
          return settled
            ? { kind: "complete", value }
            : { kind: "unavailable" };
        } finally {
          owned = false;
        }
      }
    );
    return result.kind === "complete" ? result.value : result;
  }
}
