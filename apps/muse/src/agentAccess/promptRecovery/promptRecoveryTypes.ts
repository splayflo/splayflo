import type { PromptRecoveryTarget } from "@splayflo/flow";
import type { NativePromptSnapshot } from "@splayflo/sync";

export type PromptMutation = {
  beforeRevision: string;
  afterRevision: string;
  before: string;
  after: string;
  recordedAt: number;
};

export type CurrentSharedPrompt = {
  canRecover: boolean;
  sharingRevision: number;
  currentRevision: string;
  snapshot: NativePromptSnapshot;
  changes: PromptMutation[];
};

export type PromptRecoveryChoice = PromptRecoveryTarget & {
  requestId: string;
  sharingRevision: number;
  expectedRevision: string;
} & ({ choice: "merged" } | { choice: "draft"; draft: NativePromptSnapshot });
