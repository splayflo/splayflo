import type { NodeIncarnation } from "@splayflo/sync";

export type AgentRole = "view" | "edit";

export type AgentCard = { nodeId: string; incarnation: NodeIncarnation };
export type AgentSelection = AgentCard & { historyRevision?: string };

export type AgentConnection = {
  id: string;
  label: string;
  connectedAt: number;
  libraryAccess?: boolean;
};

export type AgentGrant = {
  id: string;
  connectionId: string;
  role: AgentRole;
  revision: number;
  selection: AgentSelection[];
};

export type AgentCanvasAccess = {
  canvasId: string;
  storeId: string;
  title: string;
  eligibility: "ineligible" | "enrolling" | "eligible" | "replacement_pending";
  sharingRevision: number;
  audienceRevision: number;
  editEnabled: boolean;
  connections: AgentConnection[];
  grants: AgentGrant[];
  grantRevisions: Record<string, number>;
  setup: { endpoint: string; clientId: string } | null;
};

export type AgentGrantRequest = {
  requestId: string;
  connectionId: string;
  expectedRevision: number;
  role: AgentRole | null;
  selection?: AgentSelection[];
};

export type AgentActivityEntry = {
  changeId: string;
  /** Older servers omit this. Earlier edits may lack a recorded identity. */
  agentId?: string | null;
  label: string;
  summary: string;
  at: number;
  focus: AgentCard[];
  removing: AgentCard[];
  undoDeadline: number | null;
  undoState: "available" | "undone" | "superseded" | "expired";
  supersededWires: string[];
};

export type AgentActivityCursor = Pick<AgentActivityEntry, "at" | "changeId">;
export type AgentActivityPage = {
  entries: AgentActivityEntry[];
  nextCursor: AgentActivityCursor | null;
};

export type AgentOutcome<T> =
  | { kind: "ok"; value: T }
  | { kind: "refused"; code: string; nodeId?: string }
  | { kind: "ambiguous" };
