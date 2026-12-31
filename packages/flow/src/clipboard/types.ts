import type { Edge, Node, XYPosition } from "@xyflow/react";
import type { MediaRef } from "@/assets/types";
import type { GenerationMeta } from "@/llmHistory/types";
import type { FlowNodeSpec, FlowRegistry } from "@/registry/types";

export type FlowClipboardLlmVersion = {
  text: string;
  startedAt: number;
  finishedAt: number;
  media?: MediaRef;
  audioTakes?: GenerationAudioTakeSet;
  selectedTrackId?: string;
  gen: GenerationMeta;
};

export type FlowClipboardTextVersion = {
  markdown: string;
};

export type FlowClipboardHistoryEntry =
  | { kind: "llm"; version: FlowClipboardLlmVersion }
  | { kind: "textEditor"; version: FlowClipboardTextVersion };

export type FlowClipboardPayload = {
  type: "splayflo/flow-clipboard";
  version: 1;
  nodes: Node[];
  edges: Edge[];
  histories: Record<string, FlowClipboardHistoryEntry>;
};

export type FlowRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PasteRegistry = Pick<
  FlowRegistry<Record<string, unknown>>,
  "targetHandleAliases" | "removedSourceHandles" | "isValidConnection"
> & {
  definitions: ReadonlyMap<
    string,
    Pick<
      FlowNodeSpec<Record<string, unknown>>,
      "sizing" | "initialWidth" | "initialHeight" | "inputs"
    >
  >;
};

export type PlanPasteInput = {
  payload: FlowClipboardPayload;
  currentNodes: Node[];
  currentEdges: Edge[];
  registry: PasteRegistry;
  n: number;
  visibleFlowRect: FlowRect;
  idFactory: () => string;
  now: () => number;
  rescueDelta?: XYPosition;
};

export type PlanPasteHistoryWrite =
  | {
      kind: "llm";
      nodeId: string;
      versionId: string;
      version: FlowClipboardLlmVersion;
    }
  | {
      kind: "textEditor";
      nodeId: string;
      versionId: string;
      version: FlowClipboardTextVersion;
    };

export type PlanPasteResult = {
  nodes: Node[];
  edges: Edge[];
  pastedNodes: Node[];
  pastedEdges: Edge[];
  skippedNodes: number;
  skippedEdges: number;
  rescueDelta: XYPosition;
  histories: PlanPasteHistoryWrite[];
};

import type { GenerationAudioTakeSet } from "@splayflo/sync";
