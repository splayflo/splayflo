import type {
  CanvasMutation,
  NodeIncarnation,
  SyncEvent,
} from "@splayflo/sync";
import type {
  museAgentActivity,
  museAgentCanvases,
  museAgentConnections,
  museAgentFeed,
  museAgentGrants,
} from "@/core/db/schema";

export type AgentConnection = typeof museAgentConnections.$inferSelect;
export type AgentCanvasState = typeof museAgentCanvases.$inferSelect;
export type AgentGrant = typeof museAgentGrants.$inferSelect;
export type AgentActivity = typeof museAgentActivity.$inferSelect;
export type AgentActivityCursor = { at: number; changeId: string };
export type AgentFeedEntry = typeof museAgentFeed.$inferSelect;
export type AgentActor = Pick<AgentConnection, "personId" | "storeId"> & {
  connectionId: string;
  credentialReference?: string;
  credentialExpiresAt?: number;
};
export type AgentCanvasScope = Pick<
  AgentCanvasState,
  "personId" | "storeId" | "canvasId"
>;
export type AgentAuthority = {
  connection: AgentConnection;
  canvas: AgentCanvasState;
  grant: AgentGrant;
  referenceGrantId: string;
};
export type AgentHandoff = {
  nodeId: string;
  incarnation: NodeIncarnation;
  historyRevision?: string;
};
export type AgentGrantChange = {
  requestId: string;
  connectionId: string;
  expectedRevision: number;
  role: AgentGrant["role"] | null;
  selection?: AgentHandoff[];
};
export type AgentSharingSetup = { clientId?: string; endpoint?: string };
export type AgentSharingRefusal = {
  kind: "refused";
  code: string;
  nodeId?: string;
};
export type AgentGrantChangeReceipt =
  | AgentSharingRefusal
  | { kind: "saved"; grant: AgentGrant | null; revision: number };
export type AgentCanvasRead = AgentAuthority & {
  tx: CanvasMutation;
  graph: NonNullable<ReturnType<CanvasMutation["readCanvas"]>>;
};
export type AgentAnnouncer = (event: SyncEvent) => void;
