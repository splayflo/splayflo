import { MarkdownRenderer, ViewerHint } from "@splayflo/uikit";
import { useRunStreamReasoning } from "@/llmStream/useRunStreamReasoning";
import { useRunStreamText } from "@/llmStream/useRunStreamText";

const STREAMABLE = new Set(["markdown", "text"]);

/** The only component that subscribes to the content of a live run. */
export function StreamedText({
  nodeId,
  runId,
  datatype,
  idleHint = "Waiting for output…",
}: {
  nodeId: string;
  runId: string;
  datatype: string;
  idleHint?: string;
}) {
  const text = useRunStreamText(nodeId, runId);
  const reasoning = useRunStreamReasoning(nodeId, runId);
  const content = text ?? "";
  const thought = reasoning ?? "";

  if (!STREAMABLE.has(datatype) || (content === "" && thought === "")) {
    return <ViewerHint>{idleHint}</ViewerHint>;
  }

  return <MarkdownRenderer isStreaming reasoning={thought} value={content} />;
}
