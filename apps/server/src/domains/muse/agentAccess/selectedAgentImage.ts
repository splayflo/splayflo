import { isGenerationHistoryVersion } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { agentNodeMedia } from "./agentNodeMedia";
import { AGENT_IMAGE_KINDS } from "./graph/agentImageKinds";
import { identityOf, nodesOf } from "./graph/graphState";
import type { AgentCanvasRead } from "./types";

/** Allows only the current typed image result of a supported existing card. */
export function selectedAgentImage(context: AgentCanvasRead, nodeId: string) {
  const node = nodesOf(context.graph.doc).get(nodeId);
  const identity = identityOf(nodeId, node);
  if (identity === null || !(node instanceof Y.Map)) {
    return null;
  }
  const kind: unknown = node.get("type");
  if (kind === "media" && context.connection.canvasOperations) {
    const media = agentNodeMedia(context, nodeId);
    return media?.kind === "image"
      ? {
          nodeId,
          incarnation: identity.incarnation,
          assetId: media.assetId,
          versionId: media.assetId,
        }
      : null;
  }
  if (typeof kind !== "string" || !AGENT_IMAGE_KINDS.has(kind)) {
    return null;
  }
  const history = context.tx.readHistory("llm", nodeId);
  if (history.kind !== "present") {
    return null;
  }
  const { record } = history;
  const selected = record.versions.find(
    ({ id }) => id === record.selectedVersionId
  );
  if (
    !(isGenerationHistoryVersion(selected) && "modality" in selected.gen) ||
    selected.gen.modality !== "image"
  ) {
    return null;
  }
  const media = selected.media;
  if (
    media === undefined ||
    ("kind" in media && media.kind !== "image" && media.kind !== undefined) ||
    !("assetId" in media) ||
    typeof media.assetId !== "string" ||
    !/^[a-f0-9]{64}$/u.test(media.assetId)
  ) {
    return null;
  }
  return {
    nodeId,
    incarnation: identity.incarnation,
    versionId: selected.id,
    assetId: media.assetId,
  };
}
