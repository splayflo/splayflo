import { decodeGenerationAck, GENERATION_PROTOCOL } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import { isRecord } from "@/utils/isRecord";
import {
  SYNC_GENERATION_COMMAND_KEY,
  SYNC_GENERATION_MODE_KEY,
  SYNC_GENERATION_RECEIPT_KEY,
  SYNC_GENERATION_STORE,
  SYNC_GENERATION_UNCERTAINTY_KEY,
  SYNC_META_STORE,
  SYNC_OBSERVED_GENERATION_KEY,
} from "./constants";
import { readGenerationActionReceipt } from "./readGenerationActionReceipt";
import {
  isGenerationStoreId,
  readGenerationAssetIds,
  readGenerationCommand,
} from "./readGenerationCommand";
import { syncDatabaseName } from "./syncDatabaseName";
import type { GenerationCommand, GenerationCommandReply } from "./types";

type LegacyLayout = typeof SYNC_META_STORE | typeof SYNC_GENERATION_STORE;
type LegacyEntryPosition = {
  layout: LegacyLayout;
  key: string[];
  world: string;
  serialized: string;
};

export type LegacyGenerationReceipt = {
  operation: GenerationCommand["operation"];
  revision: number;
  reply: GenerationCommandReply;
  assetIds: readonly string[];
};

export type LegacyGenerationEntry = LegacyEntryPosition &
  (
    | { kind: "command" | "uncertainty"; value: GenerationCommand }
    | { kind: "receipt"; value: LegacyGenerationReceipt }
    | { kind: "mode"; value: typeof GENERATION_PROTOCOL }
    | { kind: "observed"; value: true }
  );

type LegacyGenerationSources =
  | { status: "absent" }
  | { status: "inaccessible" | "malformed"; error: unknown }
  | {
      status: "readable";
      hasPreviewStore: boolean;
      entries: LegacyGenerationEntry[];
    };

const META_KINDS: ReadonlyMap<unknown, LegacyGenerationEntry["kind"]> = new Map(
  [
    [SYNC_GENERATION_COMMAND_KEY, "command"],
    [SYNC_GENERATION_UNCERTAINTY_KEY, "uncertainty"],
    [SYNC_GENERATION_RECEIPT_KEY, "receipt"],
    [SYNC_GENERATION_MODE_KEY, "mode"],
    [SYNC_OBSERVED_GENERATION_KEY, "observed"],
  ]
);
const COMMAND_FIELDS = new Set([
  "version",
  "personId",
  "world",
  "batchId",
  "operation",
  "intent",
  "revision",
  "assetIds",
  "firstAttempt",
  "failures",
  "retryAt",
  "lastDiagnostic",
  "missingFromStore",
  "action",
  "retryStoreId",
]);
const RECEIPT_FIELDS = new Set(["revision", "operation", "reply", "assetIds"]);

class MalformedLegacyGeneration extends Error {
  constructor() {
    super("Unreadable generation state in the legacy device database");
  }
}

export function legacyGenerationStores(db: IDBDatabase): LegacyLayout[] {
  return db.objectStoreNames.contains(SYNC_GENERATION_STORE)
    ? [SYNC_META_STORE, SYNC_GENERATION_STORE]
    : [SYNC_META_STORE];
}

/**
 * Compare the entire stored value, independently of field order. Plain JSON
 * would omit undefined fields and coerce -0, sparse arrays, and other types.
 */
export function serializeLegacyGenerationValue(value: unknown): string {
  const ancestors = new Set<object>();
  function encode(item: unknown): unknown {
    if (
      item === null ||
      typeof item === "boolean" ||
      typeof item === "string" ||
      (typeof item === "number" && Number.isFinite(item))
    ) {
      return Object.is(item, -0) ? ["negative-zero"] : item;
    }
    if (item === undefined) {
      return ["undefined"];
    }
    if (typeof item !== "object" || ancestors.has(item)) {
      throw new MalformedLegacyGeneration();
    }
    ancestors.add(item);
    try {
      if (Array.isArray(item)) {
        const keys = Object.keys(item);
        if (
          keys.length !== item.length ||
          keys.some((key, index) => key !== String(index))
        ) {
          throw new MalformedLegacyGeneration();
        }
        return ["array", Array.from(item, encode)];
      }
      if (
        !(isRecord(item) && Object.getPrototypeOf(item) === Object.prototype)
      ) {
        throw new MalformedLegacyGeneration();
      }
      return [
        "object",
        Object.keys(item)
          .sort()
          .map((key) => [key, encode(item[key])]),
      ];
    } finally {
      ancestors.delete(item);
    }
  }
  return JSON.stringify(encode(value));
}

function decodeReceipt(
  value: unknown,
  batchId: string,
  commandId: string | undefined
): LegacyGenerationReceipt {
  if (
    !isRecord(value) ||
    Object.keys(value).some((field) => !RECEIPT_FIELDS.has(field)) ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision <= 0 ||
    (value.operation !== "submit" &&
      value.operation !== "stop" &&
      value.operation !== "action")
  ) {
    throw new MalformedLegacyGeneration();
  }
  const assetIds = readGenerationAssetIds(value.assetIds ?? []);
  const reply =
    decodeGenerationAck(value.reply) ??
    readGenerationActionReceipt(value.reply);
  if (
    assetIds === null ||
    reply?.batchId !== batchId ||
    (reply.status === "action"
      ? value.operation !== "action" || reply.commandId !== commandId
      : value.operation === "action" || commandId !== undefined)
  ) {
    throw new MalformedLegacyGeneration();
  }
  return {
    revision: value.revision,
    operation: value.operation,
    reply,
    assetIds,
  };
}

function decodeEntry(
  layout: LegacyLayout,
  key: IDBValidKey,
  kind: LegacyGenerationEntry["kind"],
  value: unknown,
  personId: string
): LegacyGenerationEntry {
  if (
    !(
      Array.isArray(key) &&
      key.every((part): part is string => typeof part === "string")
    )
  ) {
    throw new MalformedLegacyGeneration();
  }
  const scope: string[] = layout === SYNC_META_STORE ? key.slice(1) : key;
  const [world, batchId, commandId] = scope;
  if (world === undefined || world.trim() === "") {
    throw new MalformedLegacyGeneration();
  }
  const position = {
    layout,
    key,
    world,
    serialized: serializeLegacyGenerationValue(value),
  };
  if (kind === "mode" || kind === "observed") {
    if (scope.length !== 1) {
      throw new MalformedLegacyGeneration();
    }
    if (kind === "mode" && value === GENERATION_PROTOCOL) {
      return { ...position, kind, value };
    }
    if (kind === "observed" && value === true) {
      return { ...position, kind, value };
    }
    throw new MalformedLegacyGeneration();
  }
  if (
    !isGenerationStoreId(batchId) ||
    (scope.length !== 2 &&
      !(scope.length === 3 && isGenerationStoreId(commandId)))
  ) {
    throw new MalformedLegacyGeneration();
  }
  if (kind === "receipt") {
    return {
      ...position,
      kind,
      value: decodeReceipt(value, batchId, commandId),
    };
  }
  if (
    !isRecord(value) ||
    Object.keys(value).some((field) => !COMMAND_FIELDS.has(field)) ||
    (isRecord(value.intent) &&
      Object.hasOwn(value.intent, "firstAttemptStoreId")) ||
    (isRecord(value.firstAttempt) &&
      Object.keys(value.firstAttempt).some(
        (field) => field !== "storeId" && field !== "at"
      ))
  ) {
    throw new MalformedLegacyGeneration();
  }
  const command = readGenerationCommand(value);
  if (
    command.personId !== personId ||
    command.world !== world ||
    command.batchId !== batchId ||
    (command.operation === "action"
      ? command.action.commandId !== commandId
      : commandId !== undefined ||
        Object.hasOwn(value, "action") ||
        Object.hasOwn(value, "retryStoreId")) ||
    (kind === "uncertainty" &&
      (command.operation === "action" ||
        !("children" in command.intent) ||
        command.missingFromStore === undefined))
  ) {
    throw new MalformedLegacyGeneration();
  }
  return { ...position, kind, value: command };
}

/** Discover both physical layouts in the caller's single transaction. */
export async function readLegacyGenerationEntries(
  tx: IDBTransaction,
  personId: string
): Promise<LegacyGenerationEntry[]> {
  if (personId.trim() === "" || tx.db.name !== syncDatabaseName(personId)) {
    throw new MalformedLegacyGeneration();
  }
  const sets = await Promise.all(
    legacyGenerationStores(tx.db).map(async (layout) => {
      const store = tx.objectStore(layout);
      const keys = await promisifyRequest(store.getAllKeys());
      return await Promise.all(
        keys.flatMap((key) => {
          const kind =
            layout === SYNC_GENERATION_STORE
              ? "command"
              : META_KINDS.get(Array.isArray(key) ? key[0] : key);
          if (kind === undefined) {
            return [];
          }
          return [
            promisifyRequest<unknown>(store.get(key)).then((value) => {
              try {
                return decodeEntry(layout, key, kind, value, personId);
              } catch {
                throw new MalformedLegacyGeneration();
              }
            }),
          ];
        })
      );
    })
  );
  return sets.flat();
}

/** A failed or malformed inspection is never equivalent to absence. */
export async function readLegacyGenerationSources(
  db: IDBDatabase | null,
  personId: string
): Promise<LegacyGenerationSources> {
  if (db === null) {
    return { status: "absent" };
  }
  try {
    const stores = legacyGenerationStores(db);
    const entries = await readLegacyGenerationTransaction(db, (tx) =>
      readLegacyGenerationEntries(tx, personId)
    );
    return {
      status: "readable",
      hasPreviewStore: stores.includes(SYNC_GENERATION_STORE),
      entries,
    };
  } catch (error) {
    return {
      status:
        error instanceof MalformedLegacyGeneration
          ? "malformed"
          : "inaccessible",
      error,
    };
  }
}

/** Wait for the source snapshot transaction to finish before relying on it. */
export async function readLegacyGenerationTransaction<T>(
  db: IDBDatabase,
  read: (tx: IDBTransaction) => Promise<T>
): Promise<T> {
  const tx = db.transaction(legacyGenerationStores(db));
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("The legacy read aborted"));
  });
  const [answer] = await Promise.all([read(tx), committed]);
  return answer;
}
