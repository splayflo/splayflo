import type { Node } from "@xyflow/react";
import type { GenerativeNodeKind } from "./isGenerativeNodeKind";

export function rewriteLegacyLlmNode(
  node: Node,
  kind: GenerativeNodeKind
): Node {
  if (kind === "llmVideo") {
    const { imageBatch: _imageBatch, ...data } = node.data;
    return {
      ...node,
      type: kind,
      data: { ...data, kind },
    };
  }

  const {
    videoBatch: _videoBatch,
    imageBatch: _imageBatch,
    jobId: _jobId,
    jobIds: _jobIds,
    ...data
  } = node.data;

  return {
    ...node,
    type: kind,
    data: { ...data, kind },
  };
}
