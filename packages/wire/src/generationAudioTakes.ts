import type {
  GenerationDelivery,
  GenerationExecution,
  GenerationInputRef,
  GenerationOutput,
} from "./generationTypes";

export type GenerationAudioTakeMedia = Extract<
  GenerationInputRef,
  { kind: "audio" }
> & {
  mime: "audio/mpeg" | "audio/wav";
};

export type GenerationAudioTakeSlot = {
  position: number;
  trackId: string | null;
  title: string;
  diagnostic?: string;
} & (
  | { status: "ready"; media: GenerationAudioTakeMedia }
  | { status: "pending" | "unavailable" | "invalid"; media?: never }
);

export type GenerationAudioTakeSet = {
  taskId: string;
  primaryTrackId: string | null;
  slots: readonly GenerationAudioTakeSlot[];
};

export type GenerationAttentionEntry = {
  batchId: string;
  runId: string;
  execution: GenerationExecution;
  output: GenerationOutput;
  delivery: GenerationDelivery;
  diagnostic: string | null;
  recoveryDiagnostic: string | null;
  canCheckAgain?: boolean;
  canRetryResult?: boolean;
  audioTakes?: GenerationAudioTakeSet;
};
