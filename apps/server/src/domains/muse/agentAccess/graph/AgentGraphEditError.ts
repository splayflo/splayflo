import type { AgentGraphErrorCode, AgentWire } from "./types";

export class AgentGraphEditError extends Error {
  readonly code: AgentGraphErrorCode;
  readonly operation: number | null;
  readonly details: { nodeId?: string; wire?: AgentWire } | undefined;

  constructor(
    code: AgentGraphErrorCode,
    operation: number | null,
    message: string,
    details?: { nodeId?: string; wire?: AgentWire }
  ) {
    super(message);
    this.name = "AgentGraphEditError";
    this.code = code;
    this.operation = operation;
    this.details = details;
  }
}
