/** Owner-scoped Muse notification for an already-committed Activity change. */
export type AgentActivityEvent = {
  storeId: string;
  canvasId: string;
  changeId: string;
  action: "edit" | "undo";
};
