import type { LockManagerLike } from "@/storage/types";
import type {
  GenerationCommand,
  GenerationCommandReply,
  SyncTabChannel,
} from "./types";

export type GenerationOutboxOptions = {
  db: IDBDatabase;
  personId: string;
  locks?: LockManagerLike | null;
  tabChannel?: Pick<
    SyncTabChannel,
    | "onGenerationStop"
    | "postGenerationStop"
    | "onGenerationSettled"
    | "postGenerationSettled"
  >;
  canEnqueue?: (
    world: string,
    operation: GenerationCommand["operation"]
  ) => boolean;
};

export type GenerationReceipt = {
  revision: number;
  operation: GenerationCommand["operation"];
  reply: GenerationCommandReply;
  assetIds: readonly string[];
};

export type GenerationOutboxRead = {
  getCommand: (
    key: string[],
    runnable?: boolean
  ) => Promise<GenerationCommand | null>;
  listCommands: (runnable: boolean) => Promise<GenerationCommand[]>;
  readReceipt: (key: string[]) => Promise<GenerationReceipt | null>;
  hasArchived: (key: string[]) => Promise<boolean>;
  hasServerMode: () => Promise<boolean>;
  hasObservedGeneration: () => Promise<boolean>;
  canUseServerMode: (
    storeId?: string,
    enqueue?: GenerationCommand["operation"]
  ) => Promise<boolean>;
};

export type GenerationOutboxWrite = GenerationOutboxRead & {
  addCommand: (row: GenerationCommand) => Promise<void>;
  putCommand: (row: GenerationCommand) => Promise<void>;
  deleteCommand: (row: GenerationCommand) => Promise<void>;
  archiveCommand: (row: GenerationCommand) => Promise<void>;
  putReceipt: (key: string[], receipt: GenerationReceipt) => Promise<void>;
  recordServerMode: () => Promise<void>;
  recordObservedGeneration: () => Promise<boolean>;
  canAttempt: (row: GenerationCommand) => Promise<boolean>;
};

export type GenerationEnqueue =
  | {
      operation: "submit";
      command: Extract<GenerationCommand, { operation: "submit" }>;
    }
  | { operation: "stop" | "action" };

export type GenerationOutboxBackend = {
  inputRetention: "legacy" | "protected";
  read: <T>(
    world: string,
    work: (store: GenerationOutboxRead) => Promise<T>
  ) => Promise<T>;
  edit: <T>(
    world: string,
    signal: AbortSignal,
    work: (store: GenerationOutboxWrite) => Promise<T>,
    enqueue?: GenerationEnqueue
  ) => Promise<T>;
};

export function generationCommandKey(row: GenerationCommand): string[] {
  return row.operation === "action"
    ? [row.world, row.batchId, row.action.commandId]
    : [row.world, row.batchId];
}
