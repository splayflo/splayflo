import type { AgentOwnerApi } from "./createAgentOwnerApi";
import type { AgentGrantRequest, AgentOutcome } from "./types";

export type AgentManagement =
  | {
      kind: "grant";
      body: AgentGrantRequest;
    }
  | {
      kind: "disconnect";
      connectionId: string;
      requestId: string;
    };

type Pending = {
  action: AgentManagement;
  running: boolean;
};

/** Navigation or dismissal keeps an unresolved decision available for the same tab. */
const pending = new Map<string, Pending>();

export function pendingAgentManagement(scope: string): AgentManagement | null {
  return pending.get(scope)?.action ?? null;
}

export async function settleAgentManagement({
  api,
  canvasId,
  scope,
  action,
  retry,
}: {
  api: Pick<
    AgentOwnerApi,
    "setGrant" | "grantDecision" | "revokeConnection" | "connectionDecision"
  >;
  canvasId: string;
  scope: string;
  action: AgentManagement;
  retry: boolean;
}): Promise<AgentOutcome<true>> {
  const cached = pending.get(scope);
  if (cached?.running || (cached !== undefined && cached.action !== action)) {
    return { kind: "ambiguous" };
  }
  const slot = cached ?? { action, running: false };
  slot.running = true;
  pending.set(scope, slot);

  const send = () =>
    action.kind === "grant"
      ? api.setGrant(canvasId, action.body)
      : api.revokeConnection(action.connectionId, action.requestId);
  const read = () =>
    action.kind === "grant"
      ? api.grantDecision(canvasId, action.body.requestId)
      : api.connectionDecision(action.connectionId, action.requestId);
  try {
    if (cached !== undefined) {
      const decision = await read();
      if (decision.kind === "ok") {
        pending.delete(scope);
        return { kind: "ok", value: true };
      }
      if (!retry || decision.kind === "ambiguous") {
        return { kind: "ambiguous" };
      }
    }
    const sent = await send();
    if (sent.kind === "ok") {
      pending.delete(scope);
      return { kind: "ok", value: true };
    }
    if (
      sent.kind === "refused" &&
      (cached === undefined || sent.code !== "sign_in")
    ) {
      pending.delete(scope);
      return sent;
    }
    const decision = await read();
    if (decision.kind === "ok") {
      pending.delete(scope);
      return { kind: "ok", value: true };
    }
    return { kind: "ambiguous" };
  } catch {
    return { kind: "ambiguous" };
  } finally {
    slot.running = false;
  }
}
