import type {
  AgentActivityEntry,
  AgentActivityPage,
  AgentCanvasAccess,
  AgentCard,
  AgentConnection,
  AgentGrant,
  AgentSelection,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isCard(value: unknown): value is AgentCard {
  return (
    isRecord(value) &&
    typeof value.nodeId === "string" &&
    isRecord(value.incarnation) &&
    isRevision(value.incarnation.client) &&
    isRevision(value.incarnation.clock)
  );
}

function isSelection(value: unknown): value is AgentSelection {
  return (
    isRecord(value) &&
    (value.historyRevision === undefined ||
      typeof value.historyRevision === "string") &&
    isCard(value)
  );
}

function isConnection(value: unknown): value is AgentConnection {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    (value.libraryAccess === undefined ||
      typeof value.libraryAccess === "boolean") &&
    isRevision(value.connectedAt)
  );
}

function isGrant(value: unknown): value is AgentGrant {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.connectionId === "string" &&
    (value.role === "view" || value.role === "edit") &&
    isRevision(value.revision) &&
    Array.isArray(value.selection) &&
    value.selection.every(isSelection)
  );
}

function isActivityEntry(value: unknown): value is AgentActivityEntry {
  return (
    isRecord(value) &&
    typeof value.changeId === "string" &&
    (value.agentId === undefined ||
      value.agentId === null ||
      (typeof value.agentId === "string" && value.agentId.trim() !== "")) &&
    typeof value.label === "string" &&
    typeof value.summary === "string" &&
    isRevision(value.at) &&
    Array.isArray(value.focus) &&
    value.focus.every(isCard) &&
    Array.isArray(value.removing) &&
    value.removing.every(isCard) &&
    Array.isArray(value.supersededWires) &&
    value.supersededWires.every((wire) => typeof wire === "string") &&
    (value.undoDeadline === null || isRevision(value.undoDeadline)) &&
    (value.undoState === "available" ||
      value.undoState === "undone" ||
      value.undoState === "superseded" ||
      value.undoState === "expired")
  );
}

export function readCanvasAccess(value: unknown): AgentCanvasAccess | null {
  if (
    !isRecord(value) ||
    typeof value.canvasId !== "string" ||
    typeof value.storeId !== "string" ||
    typeof value.title !== "string" ||
    (value.eligibility !== "ineligible" &&
      value.eligibility !== "enrolling" &&
      value.eligibility !== "eligible" &&
      value.eligibility !== "replacement_pending") ||
    !isRevision(value.sharingRevision) ||
    !isRevision(value.audienceRevision) ||
    !Array.isArray(value.connections) ||
    !value.connections.every(isConnection) ||
    !Array.isArray(value.grants) ||
    !value.grants.every(isGrant) ||
    !isRecord(value.grantRevisions)
  ) {
    return null;
  }
  const grantRevisions: Record<string, number> = Object.fromEntries(
    Object.entries(value.grantRevisions).flatMap(([key, revision]) =>
      isRevision(revision) ? [[key, revision]] : []
    )
  );
  const setup =
    isRecord(value.setup) &&
    typeof value.setup.endpoint === "string" &&
    typeof value.setup.clientId === "string"
      ? { endpoint: value.setup.endpoint, clientId: value.setup.clientId }
      : null;
  return {
    canvasId: value.canvasId,
    storeId: value.storeId,
    title: value.title,
    eligibility: value.eligibility,
    sharingRevision: value.sharingRevision,
    audienceRevision: value.audienceRevision,
    editEnabled: value.editEnabled === true,
    connections: value.connections,
    grants: value.grants,
    grantRevisions,
    setup,
  };
}

export function readGrantDecision(
  value: unknown
): { grant: AgentGrant | null; revision: number } | null {
  return isRecord(value) &&
    value.kind === "saved" &&
    (value.grant === null || isGrant(value.grant)) &&
    isRevision(value.revision)
    ? { grant: value.grant, revision: value.revision }
    : null;
}

export function readConnectionRevoke(value: unknown): true | null {
  return isRecord(value) && value.kind === "revoked" ? true : null;
}

export function readActivity(value: unknown): AgentActivityPage | null {
  if (
    !(
      isRecord(value) &&
      Array.isArray(value.entries) &&
      value.entries.every(isActivityEntry)
    )
  ) {
    return null;
  }
  const { entries, nextCursor } = value;
  if (nextCursor === null) {
    return { entries, nextCursor };
  }
  const last = entries.at(-1);
  return isRecord(nextCursor) &&
    last !== undefined &&
    nextCursor.at === last.at &&
    nextCursor.changeId === last.changeId
    ? { entries, nextCursor: { at: last.at, changeId: last.changeId } }
    : null;
}

export function readActivityEntry(value: unknown): AgentActivityEntry | null {
  return isActivityEntry(value) ? value : null;
}

export function readUndo(value: unknown): true | null {
  return isRecord(value) && value.kind === "undone" ? true : null;
}
