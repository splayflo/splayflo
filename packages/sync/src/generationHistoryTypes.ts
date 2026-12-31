import type { GenerationAudioTakeSet } from "./generationAudioTakes";

export type GenerationHistoryMedia = { mime: string; name: string };
export type GenerationHistoryMeta = { operation: string; mock: boolean };

export type FinalizedGenerationCursor = { batchId: string; number: number };

export type GenerationHistoryVersion<Media, Meta> = {
  id: string;
  number: number;
  text: string;
  startedAt: number;
  finishedAt: number;
  batchId?: string;
  launchIndex?: number;
  media?: Media;
  audioTakes?: GenerationAudioTakeSet;
  gen: Meta;
};

export type GenerationHistoryRecord<Media, Meta> = {
  schemaVersion: 1;
  canvasId: string;
  nodeId: string;
  versions: GenerationHistoryVersion<Media, Meta>[];
  selectedVersionId: string | null;
  nextVersionNumber: number;
  updatedAt: number;
  lastFinalizedGenerationCursor?: FinalizedGenerationCursor;
};

export type AppendGenerationVersionInput<Media, Meta> = Omit<
  GenerationHistoryVersion<Media, Meta>,
  "number"
> & {
  updatedAt: number;
  /** The resolved model id used when naming a new media result. */
  modelId: string;
};

export type AppendGenerationVersionOptions = {
  /** Whether the new version becomes selected. Defaults to true. */
  select?: boolean;
  timeZone?: string;
};
