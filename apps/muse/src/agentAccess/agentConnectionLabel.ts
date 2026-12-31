import type { AgentConnection } from "./types";

export function agentConnectionLabel(connection: AgentConnection): string {
  const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
  return `${connection.label} · ${date.format(connection.connectedAt)} · ${connection.id.slice(-6)}`;
}
