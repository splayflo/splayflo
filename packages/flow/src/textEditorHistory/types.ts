export type TextImportCandidate = {
  markdown: string;
  revisionKey: string;
  sourceLabel: string;
};

export type FlowTextEditorVersionOrigin =
  | { type: "manual" }
  | {
      type: "import";
      sourceNodeId: string;
      sourceHandle: string;
      sourceRevisionKey: string;
      sourceLabel: string;
    }
  | { type: "file"; fileName: string };

export type FlowTextEditorVersion = {
  id: string;
  number: number;
  markdown: string;
  createdAt: number;
  parentVersionId: string | null;
  origin: FlowTextEditorVersionOrigin;
};

export type FlowTextEditorHistoryRecord = {
  schemaVersion: 1;
  canvasId: string;
  nodeId: string;
  versions: FlowTextEditorVersion[];
  selectedVersionId: string | null;
  nextVersionNumber: number;
  updatedAt: number;
};
