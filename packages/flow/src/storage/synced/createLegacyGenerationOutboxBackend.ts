import { isSameJson } from "@splayflo/sync";
import { decodeGenerationAck, GENERATION_PROTOCOL } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import { MEDIA_GC_LOCK } from "@/storage/constants";
import { isRecord } from "@/utils/isRecord";
import {
  SYNC_GENERATION_MODE_KEY,
  SYNC_GENERATION_RECEIPT_KEY,
  SYNC_GENERATION_UNCERTAINTY_KEY,
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_META_WORLD_KEY,
  SYNC_OBSERVED_GENERATION_KEY,
} from "./constants";
import { generationCommandStores } from "./generationCommandStores";
import {
  type GenerationOutboxBackend,
  type GenerationOutboxOptions,
  type GenerationOutboxWrite,
  type GenerationReceipt,
  generationCommandKey,
} from "./generationOutboxBackend";
import { getGenerationCommandStore } from "./getGenerationCommandStore";
import { inSyncTransaction } from "./inSyncTransaction";
import { readGenerationActionReceipt } from "./readGenerationActionReceipt";
import {
  readGenerationAssetIds,
  readGenerationCommand,
} from "./readGenerationCommand";
import { syncDatabaseName } from "./syncDatabaseName";

async function canUseServerMode(
  meta: IDBObjectStore,
  world: string,
  storeId?: string
): Promise<boolean> {
  const [recorded, mode, currentStore] = await Promise.all([
    promisifyRequest<unknown>(meta.get(SYNC_META_WORLD_KEY)),
    promisifyRequest<unknown>(meta.get([SYNC_GENERATION_MODE_KEY, world])),
    storeId === undefined
      ? undefined
      : promisifyRequest<unknown>(meta.get(SYNC_META_STORE_ID_KEY)),
  ]);
  return (
    recorded === world &&
    mode === GENERATION_PROTOCOL &&
    (storeId === undefined || currentStore === storeId)
  );
}

async function readReceipt(
  meta: IDBObjectStore,
  key: string[]
): Promise<GenerationReceipt | null> {
  const value: unknown = await promisifyRequest(
    meta.get([SYNC_GENERATION_RECEIPT_KEY, ...key])
  );
  if (value === undefined) {
    return null;
  }
  if (
    isRecord(value) &&
    typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) &&
    value.revision > 0 &&
    (value.operation === "submit" ||
      value.operation === "stop" ||
      value.operation === "action")
  ) {
    const reply =
      decodeGenerationAck(value.reply) ??
      readGenerationActionReceipt(value.reply);
    const assetIds = readGenerationAssetIds(value.assetIds ?? []);
    if (
      assetIds !== null &&
      reply?.batchId === key[1] &&
      (reply.status === "action"
        ? value.operation === "action" && reply.commandId === key[2]
        : value.operation !== "action" && key.length === 2)
    ) {
      return {
        revision: value.revision,
        operation: value.operation,
        reply,
        assetIds,
      };
    }
  }
  throw new Error("Unreadable generation receipt in the device database");
}

/** Compatibility storage for legacy callers and bridge reads. */
export function createLegacyGenerationOutboxBackend({
  db,
  personId,
  locks = null,
}: GenerationOutboxOptions): GenerationOutboxBackend {
  if (db.name !== syncDatabaseName(personId)) {
    throw new Error("The generation outbox belongs to a different person");
  }
  const stores = generationCommandStores(db);

  const access = (tx: IDBTransaction, world: string): GenerationOutboxWrite => {
    const commands = getGenerationCommandStore(tx);
    const meta = tx.objectStore(SYNC_META_STORE);
    const readFlag = (key: string, expected: unknown) =>
      promisifyRequest(meta.get([key, world])).then(
        (value) => value === expected
      );
    return {
      getCommand: async (key) => {
        const value: unknown = await promisifyRequest(commands.get(key));
        if (value === undefined) {
          return null;
        }
        const row = readGenerationCommand(value);
        if (
          row.personId !== personId ||
          !isSameJson(generationCommandKey(row), key)
        ) {
          throw new Error("Invalid generation command scope");
        }
        return row;
      },
      listCommands: async () => {
        const values = await promisifyRequest(commands.getAll(world));
        return values.map((value) => {
          const row = readGenerationCommand(value);
          if (row.personId !== personId || row.world !== world) {
            throw new Error("Invalid generation command scope");
          }
          return row;
        });
      },
      readReceipt: (key) => readReceipt(meta, key),
      hasArchived: async (key) =>
        (await promisifyRequest(
          meta.get([SYNC_GENERATION_UNCERTAINTY_KEY, ...key])
        )) !== undefined,
      hasServerMode: () =>
        readFlag(SYNC_GENERATION_MODE_KEY, GENERATION_PROTOCOL),
      hasObservedGeneration: () => readFlag(SYNC_OBSERVED_GENERATION_KEY, true),
      canUseServerMode: (storeId) => canUseServerMode(meta, world, storeId),
      addCommand: async (row) => {
        await promisifyRequest(commands.add(row, generationCommandKey(row)));
      },
      putCommand: async (row) => {
        await promisifyRequest(commands.put(row, generationCommandKey(row)));
      },
      deleteCommand: async (row) => {
        await promisifyRequest(commands.delete(generationCommandKey(row)));
      },
      archiveCommand: async (row) => {
        await promisifyRequest(
          meta.add(row, [
            SYNC_GENERATION_UNCERTAINTY_KEY,
            ...generationCommandKey(row),
          ])
        );
      },
      putReceipt: async (key, receipt) => {
        await promisifyRequest(
          meta.put(receipt, [SYNC_GENERATION_RECEIPT_KEY, ...key])
        );
      },
      recordServerMode: async () => {
        if ((await promisifyRequest(meta.get(SYNC_META_WORLD_KEY))) !== world) {
          throw new Error(
            "Cannot record server generation mode for an unmatched world"
          );
        }
        await promisifyRequest(
          meta.put(GENERATION_PROTOCOL, [SYNC_GENERATION_MODE_KEY, world])
        );
      },
      recordObservedGeneration: async () => {
        if (
          (await promisifyRequest(meta.get(SYNC_META_WORLD_KEY))) !== world ||
          (await readFlag(SYNC_OBSERVED_GENERATION_KEY, true))
        ) {
          return false;
        }
        await promisifyRequest(
          meta.put(true, [SYNC_OBSERVED_GENERATION_KEY, world])
        );
        return true;
      },
      canAttempt: () => Promise.resolve(true),
    };
  };

  return {
    inputRetention: "legacy",
    read: (world, work) => work(access(db.transaction(stores), world)),
    edit: (world, signal, work, enqueue) => {
      const save = () => {
        signal.throwIfAborted();
        return inSyncTransaction(db, stores, (tx) => work(access(tx, world)), {
          durability: "strict",
        });
      };
      return locks !== null &&
        enqueue !== undefined &&
        (enqueue.operation !== "submit" || enqueue.command.assetIds.length > 0)
        ? locks.request(MEDIA_GC_LOCK, { signal }, save)
        : save();
    },
  };
}
