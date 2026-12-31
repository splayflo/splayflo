type LlmStatusPhase = "streaming" | "incomplete" | "ready" | "error";

export type LlmNodeStatus = {
  phase: LlmStatusPhase;
  message: string;
};

export function deriveStatus(
  hasRunnableContent: boolean,
  isStreaming: boolean,
  errorMessage: string | null
): LlmNodeStatus {
  if (errorMessage) {
    return { phase: "error", message: errorMessage };
  }
  if (isStreaming) {
    return { phase: "streaming", message: "Streaming…" };
  }
  if (!hasRunnableContent) {
    return { phase: "incomplete", message: "Add a prompt or wire an input." };
  }
  return { phase: "ready", message: "Ready to run." };
}
