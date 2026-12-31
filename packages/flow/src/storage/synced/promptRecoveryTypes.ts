import type { NativePromptSnapshot, NodeIncarnation } from "@splayflo/sync";

export type PromptRecoveryScope = {
  personId: string;
  storeId: string;
  canvasId: string;
};

export type PromptRecoveryTarget = {
  node: { id: string; incarnation: NodeIncarnation };
  field: "context" | "user";
};

export type StoredPromptRecovery = PromptRecoveryTarget & {
  id: string;
  baseRevision: string;
  original: NativePromptSnapshot;
  draftRevision: string;
  draft: NativePromptSnapshot;
  conflict?: {
    sharingRevision: number;
    currentRevision: string;
    merged: NativePromptSnapshot;
  };
  decision?: {
    requestId: string;
    choice: "draft" | "merged";
    sharingRevision: number;
    expectedRevision: string;
  };
};

export type PromptRecoveryStorage = {
  list: (scope: PromptRecoveryScope) => Promise<StoredPromptRecovery[] | null>;
  put: (
    scope: PromptRecoveryScope,
    record: StoredPromptRecovery,
    expectedId?: string
  ) => Promise<boolean>;
  remove: (scope: PromptRecoveryScope, id: string) => Promise<boolean>;
};
