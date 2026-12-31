import type { NodeIncarnation } from "@splayflo/wire";
import type { GenerationCommand, GenerationCommandReply } from "./types";

export type OpenProtectedGenerationDatabaseToLookOptions = {
  indexedDB: IDBFactory;
  localStorage: Storage;
  personId: string;
};

export type OpenProtectedGenerationDatabaseOptions =
  OpenProtectedGenerationDatabaseToLookOptions & {
    onVersionChange?: () => void;
  };

export type MigrationReadiness =
  | { phase: "staged"; sourceDigest: string }
  // A command born protected has no source to retire.
  | { phase: "ready"; retirementToken: string | null }
  | { phase: "uncertain"; reason: string };

export type ProtectedGenerationCommand = GenerationCommand & {
  readiness: MigrationReadiness;
};

export type ProtectedGenerationScope = {
  personId: string;
  world: string;
};

type ProtectedBatchIdentity = ProtectedGenerationScope & {
  batchId: string;
  commandId?: string;
};

export type ProtectedGenerationReceipt = ProtectedBatchIdentity & {
  revision: number;
  operation: GenerationCommand["operation"];
  reply: GenerationCommandReply;
  assetIds: readonly string[];
};

export type ProtectedGenerationWorldState = ProtectedGenerationScope & {
  serverMode?: 1;
  observedGeneration?: true;
};

export type ProtectedGenerationInput = ProtectedGenerationScope & {
  hash: string;
  blob: Blob;
};

export type ProtectedGenerationMigrationSource = {
  layout: "meta" | "generationCommands";
  key: readonly string[];
  serialized: string | null;
};

export type ProtectedGenerationMigration = ProtectedBatchIdentity & {
  sourceDigest: string;
  copyDigest: string;
  retirementToken: string;
  hasPreviewStore: boolean;
  status: "staged" | "complete" | "uncertain";
  reason?: string;
  /** Exact retained legacy receipt the owner dismissed without deleting it. */
  dismissedReceiptDigest?: string;
  /** Owner discarded local work. This identity cannot be reused by a new Run. */
  discarded?: true;
  sources: readonly ProtectedGenerationMigrationSource[];
  conflictingCommands?: readonly GenerationCommand[];
  inputFacts?: readonly { hash: string; size: number; type: string }[];
  missingInputIds?: readonly string[];
};

export type ProtectedGenerationTargetReservation = ProtectedGenerationScope & {
  reservationId: string;
  kind: "delete" | "undo" | "redo" | "restore";
  canvasId: string;
  targets: readonly { nodeId: string; incarnation: NodeIncarnation }[];
  /** This local reservation was committed while holding its liveness lock. */
  liveness?: true;
  /** Server Undo uses the durable restore kind so older tabs retain its hold. */
  remoteUndo?: { changeId: string; storeId: string };
};

export type ProtectedGenerationPurge = {
  personId: string;
  /** Reserved storage scope for a decision that covers all the person's worlds. */
  world: "";
  decisionId: string;
  protectedFingerprint: string;
  legacyFingerprint: {
    database: string | null;
    registry: string | null;
    uploads: string;
  };
  confirmed: boolean;
  progress: "authorized" | "database" | "uploads" | "registry";
};

export type ProtectedGenerationRows = {
  commands: ProtectedGenerationCommand;
  receipts: ProtectedGenerationReceipt;
  uncertainty: GenerationCommand;
  worldState: ProtectedGenerationWorldState;
  inputs: ProtectedGenerationInput;
  migration: ProtectedGenerationMigration;
  targetReservations: ProtectedGenerationTargetReservation;
  purge: ProtectedGenerationPurge;
};
