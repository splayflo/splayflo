import { decodeGenerationAck, GENERATION_PROTOCOL } from "@splayflo/wire";
import { isMediaHash } from "@/storage/local/media/isMediaHash";
import { isRecord } from "@/utils/isRecord";
import {
  SYNC_GENERATION_COMMAND_KEY,
  SYNC_GENERATION_RECEIPT_KEY,
  SYNC_GENERATION_UNCERTAINTY_KEY,
} from "./constants";
import type {
  MigrationReadiness,
  ProtectedGenerationMigration,
  ProtectedGenerationMigrationSource,
  ProtectedGenerationPurge,
  ProtectedGenerationReceipt,
  ProtectedGenerationRows,
  ProtectedGenerationScope,
  ProtectedGenerationTargetReservation,
} from "./protectedGenerationTypes";
import { readGenerationActionReceipt } from "./readGenerationActionReceipt";
import {
  isGenerationStoreId,
  readGenerationAssetIds,
  readGenerationCommand,
} from "./readGenerationCommand";
import type { GenerationCommand } from "./types";

type ScopedRow = ProtectedGenerationScope & Record<string, unknown>;
type StoreName = keyof ProtectedGenerationRows;
type StoreEntry<Name extends StoreName> = {
  key: string[];
  row: ProtectedGenerationRows[Name];
};

function unreadable(): never {
  throw new Error("Unreadable protected generation record");
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function counter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function scopeOf(value: unknown, personId: string): ScopedRow {
  if (
    !isRecord(value) ||
    value.personId !== personId ||
    typeof value.world !== "string"
  ) {
    throw new Error("Invalid protected generation record scope");
  }
  return { ...value, personId, world: value.world };
}

function batchIdentity({ batchId, commandId }: ScopedRow) {
  if (
    !isGenerationStoreId(batchId) ||
    (commandId !== undefined && !isGenerationStoreId(commandId))
  ) {
    return unreadable();
  }
  return { batchId, ...(commandId === undefined ? {} : { commandId }) };
}

function batchKey({
  world,
  batchId,
  commandId,
}: {
  world: string;
  batchId: string;
  commandId?: string;
}): string[] {
  return commandId === undefined
    ? [world, batchId]
    : [world, batchId, commandId];
}

function commandKey(row: GenerationCommand): string[] {
  return batchKey({
    ...row,
    commandId: row.operation === "action" ? row.action.commandId : undefined,
  });
}

function readiness(value: unknown): MigrationReadiness {
  if (isRecord(value)) {
    if (value.phase === "staged" && nonempty(value.sourceDigest)) {
      return { phase: value.phase, sourceDigest: value.sourceDigest };
    }
    if (
      value.phase === "ready" &&
      (value.retirementToken === null || nonempty(value.retirementToken))
    ) {
      return { phase: value.phase, retirementToken: value.retirementToken };
    }
    if (value.phase === "uncertain" && nonempty(value.reason)) {
      return { phase: value.phase, reason: value.reason };
    }
  }
  return unreadable();
}

function receipt(value: ScopedRow): StoreEntry<"receipts"> {
  const { personId, world, operation, revision } = value;
  if (
    operation !== "submit" &&
    operation !== "stop" &&
    operation !== "action"
  ) {
    return unreadable();
  }
  const identity = batchIdentity(value);
  const reply =
    decodeGenerationAck(value.reply) ??
    readGenerationActionReceipt(value.reply);
  const assetIds = readGenerationAssetIds(value.assetIds);
  const matches =
    reply?.status === "action"
      ? operation === "action" && reply.commandId === identity.commandId
      : operation !== "action" && identity.commandId === undefined;
  if (
    reply?.batchId !== identity.batchId ||
    !matches ||
    !counter(revision) ||
    revision === 0 ||
    assetIds === null
  ) {
    return unreadable();
  }
  const row: ProtectedGenerationReceipt = {
    personId,
    world,
    ...identity,
    revision,
    operation,
    reply,
    assetIds,
  };
  return { key: batchKey(row), row };
}

function sameKey(left: readonly unknown[], right: readonly string[]): boolean {
  return (
    left.length === right.length && right.every((part, i) => part === left[i])
  );
}

function migrationSource(
  value: unknown,
  key: string[],
  hasPreviewStore: boolean
): ProtectedGenerationMigrationSource {
  if (
    !(
      isRecord(value) &&
      Array.isArray(value.key) &&
      (value.serialized === null || typeof value.serialized === "string")
    )
  ) {
    return unreadable();
  }
  const { layout, serialized } = value;
  if (
    layout === "generationCommands" &&
    hasPreviewStore &&
    sameKey(value.key, key)
  ) {
    return { layout, key, serialized };
  }
  const prefix: unknown = value.key[0];
  if (
    layout === "meta" &&
    (prefix === SYNC_GENERATION_COMMAND_KEY ||
      prefix === SYNC_GENERATION_RECEIPT_KEY ||
      prefix === SYNC_GENERATION_UNCERTAINTY_KEY)
  ) {
    const metaKey = [prefix, ...key];
    if (sameKey(value.key, metaKey)) {
      return { layout, key: metaKey, serialized };
    }
  }
  return unreadable();
}

function inputFact(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value.hash !== "string" ||
    !isMediaHash(value.hash) ||
    !counter(value.size) ||
    typeof value.type !== "string"
  ) {
    return unreadable();
  }
  return { hash: value.hash, size: value.size, type: value.type };
}

function migration(value: ScopedRow): StoreEntry<"migration"> {
  const {
    personId,
    world,
    sourceDigest,
    copyDigest,
    retirementToken,
    hasPreviewStore,
    status,
    reason,
    discarded,
    dismissedReceiptDigest,
  } = value;
  const identity = batchIdentity(value);
  if (
    !(
      nonempty(sourceDigest) &&
      typeof copyDigest === "string" &&
      isMediaHash(copyDigest) &&
      nonempty(retirementToken)
    ) ||
    typeof hasPreviewStore !== "boolean" ||
    (status !== "staged" && status !== "complete" && status !== "uncertain") ||
    (discarded !== undefined && discarded !== true) ||
    (status === "uncertain" ? !nonempty(reason) : reason !== undefined) ||
    (dismissedReceiptDigest !== undefined &&
      (typeof dismissedReceiptDigest !== "string" ||
        !isMediaHash(dismissedReceiptDigest))) ||
    !Array.isArray(value.sources) ||
    value.sources.length === 0
  ) {
    return unreadable();
  }
  const key = batchKey({ world, ...identity });
  const sources = value.sources.map((source: unknown) =>
    migrationSource(source, key, hasPreviewStore)
  );
  const missing =
    value.missingInputIds === undefined
      ? undefined
      : readGenerationAssetIds(value.missingInputIds);
  if (
    missing === null ||
    (value.inputFacts !== undefined && !Array.isArray(value.inputFacts)) ||
    (value.conflictingCommands !== undefined &&
      !Array.isArray(value.conflictingCommands))
  ) {
    return unreadable();
  }
  const conflicting = value.conflictingCommands?.map(readGenerationCommand);
  if (
    conflicting?.some(
      (command) =>
        command.personId !== personId || !sameKey(commandKey(command), key)
    )
  ) {
    return unreadable();
  }
  const row: ProtectedGenerationMigration = {
    personId,
    world,
    ...identity,
    sourceDigest,
    copyDigest,
    retirementToken,
    hasPreviewStore,
    status,
    ...(discarded === true ? { discarded } : {}),
    sources,
    ...(typeof reason === "string" ? { reason } : {}),
    ...(dismissedReceiptDigest === undefined ? {} : { dismissedReceiptDigest }),
    ...(conflicting === undefined ? {} : { conflictingCommands: conflicting }),
    ...(missing === undefined ? {} : { missingInputIds: missing }),
    ...(value.inputFacts === undefined
      ? {}
      : { inputFacts: value.inputFacts.map(inputFact) }),
  };
  return { key, row };
}

function reservedTarget(value: unknown) {
  if (
    !(
      isRecord(value) &&
      nonempty(value.nodeId) &&
      isRecord(value.incarnation) &&
      counter(value.incarnation.client) &&
      counter(value.incarnation.clock)
    )
  ) {
    return unreadable();
  }
  return {
    nodeId: value.nodeId,
    incarnation: {
      client: value.incarnation.client,
      clock: value.incarnation.clock,
    },
  };
}

function reservation(value: ScopedRow): StoreEntry<"targetReservations"> {
  const {
    personId,
    world,
    reservationId,
    kind,
    canvasId,
    targets,
    liveness,
    remoteUndo,
  } = value;
  if (
    !(nonempty(reservationId) && nonempty(canvasId)) ||
    (kind !== "delete" &&
      kind !== "undo" &&
      kind !== "redo" &&
      kind !== "restore") ||
    !Array.isArray(targets) ||
    (liveness !== undefined && liveness !== true)
  ) {
    return unreadable();
  }
  const remote =
    isRecord(remoteUndo) &&
    kind === "restore" &&
    liveness === true &&
    nonempty(remoteUndo.changeId) &&
    nonempty(remoteUndo.storeId)
      ? { changeId: remoteUndo.changeId, storeId: remoteUndo.storeId }
      : undefined;
  if (remoteUndo !== undefined && remote === undefined) {
    return unreadable();
  }
  const row: ProtectedGenerationTargetReservation = {
    personId,
    world,
    reservationId,
    kind,
    canvasId,
    targets: targets.map(reservedTarget),
    ...(liveness === true ? { liveness } : {}),
    ...(remote === undefined ? {} : { remoteUndo: remote }),
  };
  return { key: [world, reservationId], row };
}

function purge(value: ScopedRow): StoreEntry<"purge"> {
  const {
    personId,
    world,
    decisionId,
    protectedFingerprint,
    legacyFingerprint,
    confirmed,
    progress,
  } = value;
  if (
    world !== "" ||
    !nonempty(decisionId) ||
    !nonempty(protectedFingerprint) ||
    !isRecord(legacyFingerprint) ||
    !(
      legacyFingerprint.database === null ||
      nonempty(legacyFingerprint.database)
    ) ||
    !(
      legacyFingerprint.registry === null ||
      nonempty(legacyFingerprint.registry)
    ) ||
    !nonempty(legacyFingerprint.uploads) ||
    typeof confirmed !== "boolean" ||
    !(
      progress === "authorized" ||
      (confirmed &&
        (progress === "database" ||
          progress === "uploads" ||
          progress === "registry"))
    )
  ) {
    return unreadable();
  }
  const row: ProtectedGenerationPurge = {
    personId,
    world,
    decisionId,
    protectedFingerprint,
    legacyFingerprint: {
      database: legacyFingerprint.database,
      registry: legacyFingerprint.registry,
      uploads: legacyFingerprint.uploads,
    },
    confirmed,
    progress,
  };
  return { key: [world, decisionId], row };
}

const readRow: {
  [Name in StoreName]: (value: ScopedRow) => StoreEntry<Name>;
} = {
  commands: (value) => {
    const row = {
      ...readGenerationCommand(value),
      readiness: readiness(value.readiness),
    };
    return { key: commandKey(row), row };
  },
  receipts: receipt,
  uncertainty: (value) => {
    const row = readGenerationCommand(value);
    return { key: commandKey(row), row };
  },
  worldState: ({ personId, world, serverMode, observedGeneration }) => {
    if (
      (serverMode !== undefined && serverMode !== GENERATION_PROTOCOL) ||
      (observedGeneration !== undefined && observedGeneration !== true)
    ) {
      return unreadable();
    }
    return {
      key: [world],
      row: {
        personId,
        world,
        ...(serverMode === undefined ? {} : { serverMode }),
        ...(observedGeneration === undefined ? {} : { observedGeneration }),
      },
    };
  },
  inputs: ({ personId, world, hash, blob }) => {
    if (
      typeof hash !== "string" ||
      !isMediaHash(hash) ||
      !(blob instanceof Blob)
    ) {
      return unreadable();
    }
    return { key: [world, hash], row: { personId, world, hash, blob } };
  },
  migration,
  targetReservations: reservation,
  purge,
};

export function readProtectedGenerationRow<Name extends StoreName>(
  name: Name,
  value: unknown,
  personId: string
): StoreEntry<Name> {
  const scoped = scopeOf(value, personId);
  if (name !== "purge" && !nonempty(scoped.world)) {
    return unreadable();
  }
  return readRow[name](scoped);
}
