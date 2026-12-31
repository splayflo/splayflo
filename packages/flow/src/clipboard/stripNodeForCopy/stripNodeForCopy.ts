import type { Node } from "@xyflow/react";
import { getNodeKind } from "@/utils/getNodeKind";

export function stripNodeForCopy(node: Node, parentInCopy: boolean): Node {
  const {
    generation: _generation,
    dropActive: _dropActive,
    sceneRun: _sceneRun,
    videoBatch: _videoBatch,
    imageBatch: _imageBatch,
    modelBatch: _modelBatch,
    audioBatch: _audioBatch,
    audioTakeChoices: _audioTakeChoices,
    jobId: _jobId,
    jobIds: _jobIds,
    runId: _runId,
    // A pasted chat starts an empty conversation; its links would name
    // another chat's text nodes.
    promptLinks: _promptLinks,
    // Its unsent message is this device's, not part of the card.
    draft: _draft,
    // A copy starts unpublished: the page belongs to the node copied.
    page: _page,
    ...data
  } = structuredClone(node.data);

  return {
    id: node.id,
    type: getNodeKind(node) ?? node.type,
    position: { ...node.position },
    ...(node.width === undefined ? {} : { width: node.width }),
    ...(node.height === undefined ? {} : { height: node.height }),
    data,
    ...(parentInCopy && node.parentId !== undefined
      ? { parentId: node.parentId }
      : {}),
  };
}
