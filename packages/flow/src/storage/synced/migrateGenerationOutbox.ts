import { isSameJson } from "@splayflo/sync";
import {
  GENERATION_PROTOCOL,
  MAX_STORED_MEDIA_BYTES,
  STORED_MEDIA_TYPES,
} from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import { sha256Blob } from "@/assets/sha256Blob";
import { MEDIA_GC_LOCK } from "@/storage/constants";
import type { LockManagerLike } from "@/storage/types";
import {
  SYNC_GENERATION_COMMAND_KEY,
  SYNC_GENERATION_RECEIPT_KEY,
  SYNC_GENERATION_STORE,
  SYNC_GENERATION_UNCERTAINTY_KEY,
  SYNC_META_STORE,
} from "./constants";
import { inSyncTransaction } from "./inSyncTransaction";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  type ProtectedGenerationStoreName,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type {
  MigrationReadiness,
  ProtectedGenerationCommand,
  ProtectedGenerationInput,
  ProtectedGenerationMigration,
  ProtectedGenerationMigrationSource,
  ProtectedGenerationReceipt,
} from "./protectedGenerationTypes";
import { readAcceptedGeneration } from "./readGenerationCommand";
import {
  matchesGenerationObservation,
  readGenerationCommandReply,
} from "./readGenerationCommandReply";
import {
  type LegacyGenerationEntry,
  legacyGenerationStores,
  readLegacyGenerationSources,
  readLegacyGenerationTransaction,
  serializeLegacyGenerationValue,
} from "./readLegacyGenerationSources";
import { releaseProtectedGenerationInputs } from "./releaseProtectedGenerationInputs";
import type { GenerationCommand } from "./types";

const RETIREMENT_KEY = "generationMigrationRetired";
const REAPPEARED_SOURCE = "legacy_source_reappeared";
const COPY_STORES = [
  "commands",
  "receipts",
  "uncertainty",
  "inputs",
  "migration",
] satisfies ProtectedGenerationStoreName[];
const INPUT_TYPES: ReadonlySet<string> = new Set(STORED_MEDIA_TYPES);

type Options = {
  source: IDBDatabase | null;
  protectedDb: IDBDatabase;
  personId: string;
  /** Includes explicit activation and the fresh, fenced capability for this world. */
  canMigrate: (world: string) => boolean;
  readLocalInput: (world: string, hash: string) => Promise<Blob | undefined>;
  locks?: LockManagerLike | null;
  signal?: AbortSignal;
};

type MigrationResult =
  | { status: "inaccessible" | "malformed" | "changed"; error: unknown }
  | { status: "readable" | "absent"; pendingWorlds: ReadonlySet<string> };

type BatchScope = Pick<
  ProtectedGenerationMigration,
  "personId" | "world" | "batchId" | "commandId"
>;
type BatchEntry = Extract<
  LegacyGenerationEntry,
  { kind: "command" | "receipt" | "uncertainty" }
>;
type Batch = BatchScope & { entries: BatchEntry[] };
type StagedCopy = {
  command: GenerationCommand | null;
  receipt: ProtectedGenerationReceipt | null;
  uncertainty: GenerationCommand | null;
};

function batchKey({ world, batchId, commandId }: BatchScope): string[] {
  return commandId === undefined
    ? [world, batchId]
    : [world, batchId, commandId];
}

/** The proof or discard tombstone keeps identity and no serialized payload. */
export function compactGenerationMigration(
  migration: ProtectedGenerationMigration
): ProtectedGenerationMigration {
  const {
    reason: _reason,
    conflictingCommands: _commands,
    inputFacts: _facts,
    missingInputIds: _missing,
    ...identity
  } = migration;
  return {
    ...identity,
    status: "complete",
    sources: identity.sources.map((source) => ({
      ...source,
      serialized: null,
    })),
  };
}

function collectBatches(
  personId: string,
  entries: readonly LegacyGenerationEntry[]
): Batch[] {
  const batches = new Map<string, Batch>();
  for (const entry of entries) {
    if (entry.kind === "mode" || entry.kind === "observed") {
      continue;
    }
    const [, batchId, commandId] =
      entry.layout === SYNC_META_STORE ? entry.key.slice(1) : entry.key;
    if (batchId === undefined) {
      throw new Error("The legacy generation entry has no batch identity");
    }
    const batch = {
      personId,
      world: entry.world,
      batchId,
      ...(commandId === undefined ? {} : { commandId }),
      entries: [],
    } satisfies Batch;
    const key = JSON.stringify(batchKey(batch));
    const current: Batch = batches.get(key) ?? batch;
    current.entries.push(entry);
    batches.set(key, current);
  }
  return [...batches.values()];
}

function sourceExpectations(
  { entries, ...batch }: Batch,
  hasPreviewStore: boolean
): ProtectedGenerationMigrationSource[] {
  const key = batchKey(batch);
  const positions: Omit<ProtectedGenerationMigrationSource, "serialized">[] = [
    { layout: SYNC_META_STORE, key: [SYNC_GENERATION_COMMAND_KEY, ...key] },
    { layout: SYNC_META_STORE, key: [SYNC_GENERATION_RECEIPT_KEY, ...key] },
    { layout: SYNC_META_STORE, key: [SYNC_GENERATION_UNCERTAINTY_KEY, ...key] },
  ];
  if (hasPreviewStore) {
    positions.push({ layout: SYNC_GENERATION_STORE, key });
  }
  return positions.map((position) => ({
    ...position,
    serialized:
      entries.find(
        (entry) =>
          entry.layout === position.layout &&
          isSameJson(entry.key, position.key)
      )?.serialized ?? null,
  }));
}

function digest(value: unknown): Promise<string> {
  return sha256Blob(new Blob([serializeLegacyGenerationValue(value)]));
}

/** Fingerprint a retained legacy reply without retaining a second copy of it. */
export function fingerprintLegacyMigrationReceipt(
  sources: readonly ProtectedGenerationMigrationSource[]
): Promise<string> | null {
  const receipt = sources.find(
    ({ layout, key }) =>
      layout === SYNC_META_STORE && key[0] === SYNC_GENERATION_RECEIPT_KEY
  );
  return receipt?.serialized == null ? null : digest(receipt.serialized);
}

async function receiptForEarlierSubmit(
  stop: Extract<GenerationCommand, { operation: "stop" }>,
  receipt: ProtectedGenerationReceipt
): Promise<boolean> {
  const accepted = readAcceptedGeneration(receipt.reply);
  if (
    accepted === null ||
    receipt.operation !== "submit" ||
    receipt.revision >= stop.revision
  ) {
    return false;
  }
  if ("children" in stop.intent) {
    return (
      (await readGenerationCommandReply(
        {
          ...stop,
          operation: "submit",
          intent: stop.intent,
          revision: receipt.revision,
        },
        receipt.reply
      )) !== null
    );
  }
  return matchesGenerationObservation(stop.intent, accepted);
}

async function planCopy({ entries, ...batch }: Batch): Promise<{
  copy: StagedCopy;
  conflictingCommands: GenerationCommand[] | null;
}> {
  const commands = new Map<string, GenerationCommand>();
  let receipt: ProtectedGenerationReceipt | null = null;
  let uncertainty: GenerationCommand | null = null;
  for (const entry of entries) {
    switch (entry.kind) {
      case "command":
        commands.set(entry.serialized, entry.value);
        break;
      case "receipt":
        receipt = { ...batch, ...entry.value };
        break;
      case "uncertainty":
        uncertainty = entry.value;
        break;
      default:
        throw new Error("Unrecognized generation batch entry");
    }
  }
  const allCommands = [...commands.values()];
  const command = allCommands[0] ?? null;
  const conflict = {
    copy: { command: null, receipt: null, uncertainty: null },
    conflictingCommands:
      uncertainty === null ? allCommands : [...allCommands, uncertainty],
  };
  if (
    commands.size > 1 ||
    (uncertainty !== null && (command !== null || receipt !== null))
  ) {
    return conflict;
  }
  if (command !== null && receipt !== null) {
    if (
      receipt.revision === command.revision &&
      receipt.operation === command.operation &&
      (await readGenerationCommandReply(command, receipt.reply)) !== null
    ) {
      return {
        copy: { command: null, receipt, uncertainty },
        conflictingCommands: null,
      };
    }
    if (
      command.operation !== "stop" ||
      !(await receiptForEarlierSubmit(command, receipt))
    ) {
      return conflict;
    }
  }
  return { copy: { command, receipt, uncertainty }, conflictingCommands: null };
}

function checkAuthority(options: Options, world: string): boolean {
  return !options.signal?.aborted && options.canMigrate(world);
}

function inLock<T>(
  options: Options,
  name: string,
  work: () => Promise<T>
): Promise<T> {
  return options.locks
    ? options.locks.request(
        name,
        options.signal === undefined ? {} : { signal: options.signal },
        work
      )
    : work();
}

async function readInputCopies(
  options: Options,
  world: string,
  commands: readonly GenerationCommand[]
): Promise<{ inputs: ProtectedGenerationInput[]; missingInputIds: string[] }> {
  const hashes = new Set(commands.flatMap(({ assetIds }) => assetIds));
  const inputs: ProtectedGenerationInput[] = [];
  const missingInputIds: string[] = [];
  for (const hash of hashes) {
    const blob = await options.readLocalInput(world, hash);
    if (
      blob === undefined ||
      blob.size <= 0 ||
      blob.size > MAX_STORED_MEDIA_BYTES ||
      !INPUT_TYPES.has(blob.type) ||
      (await sha256Blob(blob)) !== hash
    ) {
      missingInputIds.push(hash);
    } else {
      inputs.push({ personId: options.personId, world, hash, blob });
    }
  }
  return { inputs, missingInputIds };
}

function inputFacts(inputs: readonly ProtectedGenerationInput[]) {
  return inputs.map(({ hash, blob }) => ({
    hash,
    size: blob.size,
    type: blob.type,
  }));
}

async function saveInputCopies(
  tx: IDBTransaction,
  scope: BatchScope,
  inputs: readonly ProtectedGenerationInput[]
): Promise<void> {
  const blobs = protectedGenerationStore(tx, "inputs", scope);
  await Promise.all(
    inputs.map(async (input) => {
      if ((await blobs.get([scope.world, input.hash])) === null) {
        await blobs.add(input);
      }
    })
  );
}

async function stageBatch(
  options: Options,
  batch: Batch,
  hasPreviewStore: boolean
): Promise<ProtectedGenerationMigration | null> {
  const { entries: _, ...scope } = batch;
  const { world } = scope;
  const key = batchKey(scope);
  const { copy, conflictingCommands } = await planCopy(batch);
  const sources = sourceExpectations(batch, hasPreviewStore);
  const sourceDigest = await digest({ hasPreviewStore, sources });
  const commands =
    conflictingCommands ?? (copy.command === null ? [] : [copy.command]);
  const stage = async () => {
    const { inputs, missingInputIds } = await readInputCopies(
      options,
      world,
      commands
    );
    const facts = inputFacts(inputs);
    const copyDigest = await digest({
      ...copy,
      inputFacts: facts,
      missingInputIds,
    });
    const evidence: ProtectedGenerationMigration = {
      ...scope,
      hasPreviewStore,
      sourceDigest,
      copyDigest,
      retirementToken: crypto.randomUUID(),
      sources,
      inputFacts: facts,
      missingInputIds,
      ...(conflictingCommands === null
        ? { status: "staged" }
        : {
            status: "uncertain",
            reason: "legacy_conflict",
            conflictingCommands,
          }),
    };
    return await inProtectedGenerationTransaction(
      options.protectedDb,
      COPY_STORES,
      async (tx) => {
        const migration = protectedGenerationStore(tx, "migration", scope);
        const existing = await migration.get(key);
        if (existing !== null || !checkAuthority(options, world)) {
          return existing;
        }
        const protectedCommands = protectedGenerationStore(
          tx,
          "commands",
          scope
        );
        const receipts = protectedGenerationStore(tx, "receipts", scope);
        const uncertainty = protectedGenerationStore(tx, "uncertainty", scope);
        const [protectedCommand, protectedReceipt, protectedUncertainty] =
          await Promise.all([
            protectedCommands.get(key),
            receipts.get(key),
            uncertainty.get(key),
          ]);
        const collision =
          protectedCommand !== null ||
          protectedReceipt !== null ||
          protectedUncertainty !== null;
        await saveInputCopies(tx, scope, inputs);
        if (!checkAuthority(options, world)) {
          throw new Error("Generation migration authority changed");
        }
        if (collision) {
          const parked = {
            ...evidence,
            status: "uncertain",
            reason: "legacy_conflict",
            conflictingCommands: commands,
          } satisfies ProtectedGenerationMigration;
          if (protectedCommand !== null) {
            await protectedCommands.put({
              ...protectedCommand,
              readiness: { phase: "uncertain", reason: "legacy_conflict" },
            });
          }
          await migration.add(parked);
          return parked;
        }
        await Promise.all([
          copy.command === null
            ? undefined
            : protectedCommands.add({
                ...copy.command,
                readiness: { phase: "staged", sourceDigest },
              }),
          copy.receipt === null ? undefined : receipts.add(copy.receipt),
          copy.uncertainty === null
            ? undefined
            : uncertainty.add(copy.uncertainty),
          migration.add(evidence),
        ]);
        return evidence;
      }
    );
  };
  return commands.some(({ assetIds }) => assetIds.length > 0)
    ? await inLock(options, MEDIA_GC_LOCK, stage)
    : await stage();
}

function withoutReadiness(
  row: ProtectedGenerationCommand | null
): GenerationCommand | null {
  if (row === null) {
    return null;
  }
  const { readiness: _, ...command } = row;
  return command;
}

async function verifyCommittedCopy(
  options: Options,
  expected: ProtectedGenerationMigration
): Promise<StagedCopy | null> {
  const key = batchKey(expected);
  const tx = options.protectedDb.transaction(COPY_STORES);
  const [command, receipt, uncertainty, migration, inputs] = await Promise.all([
    protectedGenerationStore(tx, "commands", expected).get(key),
    protectedGenerationStore(tx, "receipts", expected).get(key),
    protectedGenerationStore(tx, "uncertainty", expected).get(key),
    protectedGenerationStore(tx, "migration", expected).get(key),
    Promise.all(
      (expected.inputFacts ?? []).map(({ hash }) =>
        protectedGenerationStore(tx, "inputs", expected).get([
          expected.world,
          hash,
        ])
      )
    ),
  ]);
  const copy = { command: withoutReadiness(command), receipt, uncertainty };
  if (
    !isSameJson(migration, expected) ||
    (command !== null &&
      (command.readiness.phase !== "staged" ||
        command.readiness.sourceDigest !== expected.sourceDigest)) ||
    (await digest({
      hasPreviewStore: expected.hasPreviewStore,
      sources: expected.sources,
    })) !== expected.sourceDigest ||
    (await digest({
      ...copy,
      inputFacts: expected.inputFacts,
      missingInputIds: expected.missingInputIds,
    })) !== expected.copyDigest
  ) {
    return null;
  }
  for (const [index, fact] of (expected.inputFacts ?? []).entries()) {
    const input = inputs[index];
    if (
      input?.blob.size !== fact.size ||
      input.blob.type !== fact.type ||
      (await sha256Blob(input.blob)) !== fact.hash
    ) {
      return null;
    }
  }
  return copy;
}

async function readPhysicalRecord(
  store: IDBObjectStore,
  key: readonly string[]
): Promise<string | null> {
  const [storedKey, value] = await Promise.all([
    promisifyRequest(store.getKey([...key])),
    promisifyRequest<unknown>(store.get([...key])),
  ]);
  return storedKey === undefined ? null : serializeLegacyGenerationValue(value);
}

function readPhysicalSources(
  tx: IDBTransaction,
  sources: readonly ProtectedGenerationMigrationSource[]
) {
  return Promise.all(
    sources.map(({ layout, key }) =>
      readPhysicalRecord(tx.objectStore(layout), key)
    )
  );
}

async function refreshOwnerEvidence(
  options: Options,
  previous: ProtectedGenerationMigration,
  batch: Batch,
  hasPreviewStore: boolean
): Promise<{
  evidence: ProtectedGenerationMigration;
  pending: boolean;
} | null> {
  const source = options.source;
  const { world } = batch;
  const sources = sourceExpectations(batch, hasPreviewStore);
  const alreadyParked = previous.status === "uncertain";
  if (source === null || !checkAuthority(options, world)) {
    return alreadyParked ? { evidence: previous, pending: true } : null;
  }
  if (alreadyParked && isSameJson(previous.sources, sources)) {
    return { evidence: previous, pending: true };
  }
  const dismissedReceipt =
    !alreadyParked &&
    previous.dismissedReceiptDigest !== undefined &&
    batch.entries.length === 1 &&
    batch.entries[0]?.kind === "receipt" &&
    (await fingerprintLegacyMigrationReceipt(sources)) ===
      previous.dismissedReceiptDigest;
  // A peer may retire the first discovery snapshot while this tab is
  // reading protected evidence. Only a matching proof explains that change.
  const live = await readLegacyGenerationTransaction(source, (tx) =>
    inspectRetirement(tx, { ...previous, sources })
  );
  if (
    live.values.every((value) => value === null) &&
    (dismissedReceipt ||
      (!alreadyParked &&
        live.retired &&
        (await digest({ hasPreviewStore, sources })) === previous.sourceDigest))
  ) {
    return { evidence: previous, pending: false };
  }
  if (
    live.values.some((value, index) => value !== sources[index]?.serialized)
  ) {
    // Until an unresolved stage has committed, a changed source cannot grant
    // this world authority to use the previously completed command.
    return alreadyParked ? { evidence: previous, pending: true } : null;
  }
  if (dismissedReceipt) {
    return { evidence: previous, pending: false };
  }
  const commands = [
    ...new Map(
      batch.entries.flatMap(({ kind, value, serialized }) =>
        kind === "command" || kind === "uncertainty"
          ? [[serialized, value]]
          : []
      )
    ).values(),
  ];
  const retainedCommands = [
    ...new Map(
      [...(previous.conflictingCommands ?? []), ...commands].map((command) => [
        serializeLegacyGenerationValue(command),
        command,
      ])
    ).values(),
  ];
  const park = async () => {
    const { inputs, missingInputIds } = await readInputCopies(
      options,
      world,
      commands
    );
    return await inProtectedGenerationTransaction(
      options.protectedDb,
      ["commands", "migration", "inputs"],
      async (tx) => {
        const migration = protectedGenerationStore(tx, "migration", previous);
        const key = batchKey(previous);
        const current = await migration.get(key);
        if (
          !(isSameJson(current, previous) && checkAuthority(options, world))
        ) {
          return current?.status === "uncertain" ? current : null;
        }
        await saveInputCopies(tx, previous, inputs);
        if (!checkAuthority(options, world)) {
          throw new Error("Generation migration authority changed");
        }
        const evidence: ProtectedGenerationMigration = {
          ...previous,
          hasPreviewStore,
          sources,
          status: "uncertain",
          reason: previous.reason ?? REAPPEARED_SOURCE,
          conflictingCommands: retainedCommands,
          inputFacts: inputFacts(inputs),
          missingInputIds,
        };
        await migration.put(evidence);
        await releaseProtectedGenerationInputs(
          tx,
          previous,
          (previous.inputFacts ?? []).map(({ hash }) => hash)
        );
        return evidence;
      }
    );
  };
  const evidence = commands.some(({ assetIds }) => assetIds.length > 0)
    ? await inLock(options, MEDIA_GC_LOCK, park)
    : await park();
  return evidence === null ? null : { evidence, pending: true };
}

async function inspectRetirement(
  tx: IDBTransaction,
  evidence: ProtectedGenerationMigration
) {
  const markerKey = [RETIREMENT_KEY, ...batchKey(evidence)];
  const marker = {
    sourceDigest: evidence.sourceDigest,
    retirementToken: evidence.retirementToken,
  };
  const meta = tx.objectStore(SYNC_META_STORE);
  const [actualMarker, values] = await Promise.all([
    readPhysicalRecord(meta, markerKey),
    readPhysicalSources(tx, evidence.sources),
  ]);
  return {
    markerKey,
    marker,
    values,
    retired:
      actualMarker === serializeLegacyGenerationValue(marker) &&
      values.every((value) => value === null),
    matchesUnretired:
      actualMarker === null &&
      values.every(
        (value, index) => value === evidence.sources[index]?.serialized
      ),
  };
}

async function retireAndProve(
  options: Options,
  evidence: ProtectedGenerationMigration
): Promise<boolean> {
  const source = options.source;
  if (source === null || !checkAuthority(options, evidence.world)) {
    return false;
  }
  const stores = legacyGenerationStores(source);
  if (stores.includes(SYNC_GENERATION_STORE) !== evidence.hasPreviewStore) {
    return false;
  }
  const retired = await inSyncTransaction(
    source,
    stores,
    async (tx) => {
      const state = await inspectRetirement(tx, evidence);
      if (state.retired) {
        return true;
      }
      if (
        !(state.matchesUnretired && checkAuthority(options, evidence.world))
      ) {
        return false;
      }
      await Promise.all([
        ...evidence.sources.flatMap(({ layout, key, serialized }) =>
          serialized === null
            ? []
            : [promisifyRequest(tx.objectStore(layout).delete([...key]))]
        ),
        promisifyRequest(
          tx.objectStore(SYNC_META_STORE).add(state.marker, state.markerKey)
        ),
      ]);
      return true;
    },
    { durability: "strict" }
  );
  return (
    retired &&
    (
      await readLegacyGenerationTransaction(source, (tx) =>
        inspectRetirement(tx, evidence)
      )
    ).retired
  );
}

async function finishStage(
  options: Options,
  expected: ProtectedGenerationMigration,
  verifiedCopy: StagedCopy | null,
  retired: boolean
): Promise<boolean> {
  const key = batchKey(expected);
  return await inProtectedGenerationTransaction(
    options.protectedDb,
    ["commands", "migration", "receipts", "uncertainty"],
    async (tx) => {
      const migration = protectedGenerationStore(tx, "migration", expected);
      const current = await migration.get(key);
      if (!isSameJson(current, expected)) {
        return current?.status === "complete";
      }
      if (!checkAuthority(options, expected.world)) {
        return false;
      }
      const commands = protectedGenerationStore(tx, "commands", expected);
      const [command, receipt, uncertainty] = await Promise.all([
        commands.get(key),
        protectedGenerationStore(tx, "receipts", expected).get(key),
        protectedGenerationStore(tx, "uncertainty", expected).get(key),
      ]);
      if (!checkAuthority(options, expected.world)) {
        return false;
      }
      const reason =
        !isSameJson(verifiedCopy, {
          command: withoutReadiness(command),
          receipt,
          uncertainty,
        }) ||
        (command !== null &&
          (command.readiness.phase !== "staged" ||
            command.readiness.sourceDigest !== expected.sourceDigest))
          ? "legacy_copy_unverified"
          : retired
            ? null
            : "legacy_retirement_unproven";
      if (
        command?.readiness.phase === "staged" &&
        command.readiness.sourceDigest === expected.sourceDigest
      ) {
        const readiness: MigrationReadiness =
          reason === null
            ? { phase: "ready", retirementToken: expected.retirementToken }
            : { phase: "uncertain", reason };
        await commands.put({ ...command, readiness });
      }
      await migration.put(
        reason === null
          ? compactGenerationMigration(expected)
          : { ...expected, status: "uncertain", reason }
      );
      return reason === null;
    }
  );
}

async function preserveWorldState(
  options: Options,
  entries: readonly LegacyGenerationEntry[]
) {
  const fences = entries.filter(
    (entry) =>
      (entry.kind === "mode" || entry.kind === "observed") &&
      checkAuthority(options, entry.world)
  );
  if (fences.length === 0) {
    return;
  }
  await inProtectedGenerationTransaction(
    options.protectedDb,
    ["worldState"],
    async (tx) => {
      // Keep the legacy positives too, so a cached or bridge build still sees its fence.
      for (const { world, kind } of fences) {
        if (checkAuthority(options, world)) {
          const scope = { personId: options.personId, world };
          const store = protectedGenerationStore(tx, "worldState", scope);
          const state = await store.get([world]);
          await store.put({
            ...scope,
            ...state,
            ...(kind === "mode"
              ? { serverMode: GENERATION_PROTOCOL }
              : { observedGeneration: true }),
          });
        }
      }
    }
  );
}

async function compactPastCompletion(
  options: Options,
  evidence: ProtectedGenerationMigration
): Promise<void> {
  const compact = compactGenerationMigration(evidence);
  if (
    isSameJson(compact, evidence) ||
    !checkAuthority(options, evidence.world)
  ) {
    return;
  }
  await inProtectedGenerationTransaction(
    options.protectedDb,
    ["migration"],
    async (tx) => {
      const store = protectedGenerationStore(tx, "migration", evidence);
      if (
        isSameJson(await store.get(batchKey(evidence)), evidence) &&
        checkAuthority(options, evidence.world)
      ) {
        await store.put(compact);
      }
    }
  );
}

/** Stage immutable local evidence and retire it conditionally across the two databases. */
export async function migrateGenerationOutbox(
  options: Options
): Promise<MigrationResult> {
  return await inLock(
    options,
    protectedGenerationLockName(options.personId),
    async () => {
      const legacy = await readLegacyGenerationSources(
        options.source,
        options.personId
      );
      if (legacy.status === "inaccessible" || legacy.status === "malformed") {
        return legacy;
      }
      const pendingWorlds = new Set<string>();
      const evidenceStore = protectedGenerationStore(
        options.protectedDb.transaction("migration"),
        "migration",
        { personId: options.personId }
      );
      const evidence = new Map(
        (await evidenceStore.getAll()).map((row) => [
          JSON.stringify(batchKey(row)),
          row,
        ])
      );
      if (legacy.status === "readable") {
        await preserveWorldState(options, legacy.entries);
        for (const batch of collectBatches(options.personId, legacy.entries)) {
          const key = JSON.stringify(batchKey(batch));
          if (!checkAuthority(options, batch.world)) {
            pendingWorlds.add(batch.world);
            continue;
          }
          const row =
            evidence.get(key) ??
            (await stageBatch(options, batch, legacy.hasPreviewStore));
          if (row === null) {
            pendingWorlds.add(batch.world);
          } else if (row.status !== "staged") {
            const refreshed = await refreshOwnerEvidence(
              options,
              row,
              batch,
              legacy.hasPreviewStore
            );
            if (refreshed === null) {
              return {
                status: "changed",
                error: new Error(
                  "The legacy generation source changed during discovery"
                ),
              };
            }
            evidence.set(key, refreshed.evidence);
            if (refreshed.pending) {
              pendingWorlds.add(batch.world);
            }
          } else {
            evidence.set(key, row);
          }
        }
      }
      for (const migration of evidence.values()) {
        if (migration.status === "complete") {
          await compactPastCompletion(options, migration);
          continue;
        }
        if (
          migration.status === "uncertain" ||
          !checkAuthority(options, migration.world)
        ) {
          pendingWorlds.add(migration.world);
          continue;
        }
        const verified = await verifyCommittedCopy(options, migration);
        const retired =
          verified !== null && (await retireAndProve(options, migration));
        if (!(await finishStage(options, migration, verified, retired))) {
          pendingWorlds.add(migration.world);
        }
      }
      return { status: legacy.status, pendingWorlds };
    }
  );
}
