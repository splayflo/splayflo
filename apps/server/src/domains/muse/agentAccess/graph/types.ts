import type { NodeIncarnation, SyncHistoryRecord } from "@splayflo/sync";

export type AgentGraphIdentity = { id: string; incarnation: NodeIncarnation };
export type AgentNodeRef = AgentGraphIdentity | { name: string };
export type AgentNodeKind = string;
export type AgentPromptField = "context" | "user";
export type AgentPoint = { x: number; y: number };

export type AgentGraphOperation =
  | {
      op: "create_node";
      name: string;
      kind: AgentNodeKind;
      position: AgentPoint;
      text?: string;
      upload?: string;
    }
  | {
      op: "set_prompt";
      node: AgentNodeRef;
      field: AgentPromptField;
      fieldRevision?: string;
      inputRevision?: string;
      markdown: string;
    }
  | {
      op: "connect";
      source: AgentNodeRef;
      sourceHandle: string;
      target: AgentNodeRef;
      targetHandle: string;
      inputRevision?: string;
    }
  | {
      op: "configure_node";
      node: AgentNodeRef;
      revision?: string;
      label?: string;
      upload?: string | null;
      parent?: AgentNodeRef | null;
      position?: AgentPoint;
      width?: number;
      height?: number;
      settings?: Record<string, StoredValue>;
    }
  | { op: "disconnect"; wire: AgentGraphIdentity; revision: string };

export type AgentHistoryRead =
  | { kind: "present"; record: SyncHistoryRecord }
  | { kind: "absent" | "unreadable" | "target_gone" };

export type AgentWire = AgentGraphIdentity & {
  source: string;
  sourceHandle: string | null;
  target: string;
  targetHandle: string | null;
  revision: string;
};

export type AgentNodeSummary = AgentGraphIdentity & {
  kind: string;
  label: string;
  position: AgentPoint | null;
  parentId: string | null;
  detail: boolean;
};

export type AgentSocket = {
  handle: string;
  label: string;
  cardinality: "one" | "many";
  accepts: readonly string[];
  revision: string;
  wires: AgentWire[];
  editable: boolean;
};

export type AgentText = { markdown: string } | { unavailable: string };

export type AgentPrompt = {
  field: AgentPromptField;
  editable: boolean;
  revision: string;
  inputRevision: string;
  local: AgentText;
  effective: AgentText;
  source: AgentWire | null;
};

export type AgentNodeDetails = AgentNodeSummary & {
  revision?: string;
  settings?: Record<string, unknown>;
  media?: unknown;
  inputs: AgentSocket[];
  outputs: {
    handle: string;
    label: string;
    datatype: string;
    editable: boolean;
  }[];
  prompts: AgentPrompt[];
  note?: AgentText & { revision: string | null };
};

export type AgentGraphErrorCode =
  | "invalid_operation"
  | "conflict"
  | "input_driven"
  | "input_occupied"
  | "unsupported_connection"
  | "unsupported_markdown"
  | "size_limit";

export type StoredValue =
  | null
  | boolean
  | number
  | string
  | StoredValue[]
  | { [key: string]: StoredValue };

export type AgentStoredWire = {
  wire: AgentWire;
  source: AgentGraphIdentity;
  target: AgentGraphIdentity;
  fields: Record<string, StoredValue>;
  inputRevision: string;
};

export type AgentGraphInverse = {
  version: 1;
  nodes: {
    node: AgentGraphIdentity;
    revision: string;
    historyRevision: string;
    kind: AgentNodeKind;
  }[];
  prompts: {
    node: AgentGraphIdentity;
    field: AgentPromptField;
    revision: string;
    inputRevision: string;
    markdown: string;
  }[];
  fields?: {
    node: AgentGraphIdentity;
    scope: "node" | "data";
    key: string;
    previous: StoredValue | null;
    absent: boolean;
    revision: string;
  }[];
  added: { wire: AgentWire; inputRevision: string }[];
  removed: AgentStoredWire[];
};

export type AgentPromptChange = {
  node: AgentGraphIdentity;
  field: AgentPromptField;
  beforeRevision: string;
  afterRevision: string;
  before: string;
  after: string;
};

export type AgentGraphStaged = {
  createdNodes: (AgentGraphIdentity & {
    name: string;
    label: string;
    kind: AgentNodeKind;
  })[];
  createdWires: AgentWire[];
  removedWires: AgentWire[];
  historyWrites: SyncHistoryRecord[];
  inverse: AgentGraphInverse;
  promptChanges: AgentPromptChange[];
  summary: string[];
  affectedNodeIds: string[];
};
