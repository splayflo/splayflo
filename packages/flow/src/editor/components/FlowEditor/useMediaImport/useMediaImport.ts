import { useQueryClient } from "@tanstack/react-query";
import type { Edge, Node, XYPosition } from "@xyflow/react";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { ALL_SCOPE } from "@/canvasHistory/scopePresets";
import type { CanvasHistory } from "@/canvasHistory/types";
import {
  type CanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import {
  BATCH_VISION_NAMING_LIMIT,
  MEDIA_STORE_CONCURRENCY,
} from "@/media/constants";
import { mediaRejectionMessage } from "@/media/mediaRejectionMessage";
import { planMediaImport } from "@/media/planMediaImport";
import type { ImportedFileKind, RejectedFile } from "@/media/types";
import { fileNameToNodeName } from "@/naming/fileNameToNodeName";
import { getMediaStoreError } from "@/nodes/media/getMediaStoreError";
import { storeMediaFile } from "@/nodes/media/storeMediaFile";
import { storeModelFile } from "@/nodes/object3d/storeModelFile";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { CanvasHistories } from "@/storage/types";
import { beginMediaImport, endMediaImport } from "@/stores/flowMediaImports";
import {
  clearVisionNamingSkip,
  skipVisionNaming,
} from "@/stores/flowMediaNamingSkips";
import { startNameEditing } from "@/stores/flowNameEditing";
import { appendTextEditorHistoryVersion } from "@/textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { attachNodeToFrame } from "@/utils/attachNodeToFrame/attachNodeToFrame";
import { canGroupSelection } from "@/utils/canGroupSelection/canGroupSelection";
import { createFlowNode } from "@/utils/createFlowNode";
import { createTaskQueue } from "@/utils/createTaskQueue/createTaskQueue";
import { groupNodesByIds } from "@/utils/groupNodesByIds/groupNodesByIds";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { refitFrame } from "@/utils/refitFrame/refitFrame";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";

export type ImportMediaArgs = {
  files: readonly File[];
  origin: XYPosition;
  targetNodeId?: string;
  /** Rejections the caller detected itself, e.g. dropped directories. */
  extraRejected?: readonly RejectedFile[];
};

export type ImportMedia = (args: ImportMediaArgs) => void;

/** One accepted file, with the node it lands in. */
type ImportEntry = {
  id: string;
  file: File;
  kind: ImportedFileKind;
  position: XYPosition;
};

/**
 * Reads each text file and stores its first history version, so the text
 * editor finds its history when it mounts. Returns the text per node id; a
 * file that could not be read is absent, and gets no node.
 *
 * The history is written before the node exists, not after: a mounted editor
 * hydrates from storage and would publish an empty history over one written
 * later.
 */
async function readTextEntries({
  entries,
  canvasId,
  histories,
  notify,
}: {
  entries: readonly ImportEntry[];
  canvasId: string;
  histories: CanvasHistories;
  notify?: (message: string) => void;
}): Promise<Map<string, string>> {
  const texts = new Map<string, string>();
  await Promise.all(
    entries.map(async (entry) => {
      let markdown: string;
      try {
        markdown = await entry.file.text();
      } catch {
        notify?.(`${entry.file.name}: could not be read`);
        return;
      }
      texts.set(entry.id, markdown);
      if (markdown.trim() === "") {
        return;
      }
      const now = Date.now();
      const record = appendTextEditorHistoryVersion(
        createEmptyTextEditorHistory(canvasId, entry.id, now),
        {
          id: crypto.randomUUID(),
          markdown,
          createdAt: now,
          parentVersionId: null,
          origin: { type: "file", fileName: entry.file.name },
          updatedAt: now,
        }
      ).record;
      try {
        await histories.update("textEditor", entry.id, () => record);
      } catch {
        // The editor still opens with the text: it seeds its own first
        // version from the node value when storage holds none.
        notify?.(`${entry.file.name}: could not save its version history`);
      }
    })
  );
  return texts;
}

export function useMediaImport({
  canvasId,
  writerStatus,
  histories,
  mediaImportKind,
  textImportKind,
  modelImportKind,
  notify,
  record,
}: {
  canvasId: string;
  writerStatus: CanvasWriterStatus;
  /** The open canvas's histories: a text file's first version goes here. */
  histories: CanvasHistories;
  mediaImportKind: string | undefined;
  /** Node kind for text files. Without it, text files are refused. */
  textImportKind?: string;
  /** Node kind for GLB and FBX files. Without it, they are refused. */
  modelImportKind?: string;
  notify?: (message: string) => void;
  record: CanvasHistory["record"];
}): ImportMedia {
  const reactFlow = useReactFlow<Node, Edge>();
  const registry = useFlowRegistry();
  const queryClient = useQueryClient();
  const { put: putMedia } = useFlowStorage().media;
  const preparation = useFlowLeavePreparation();
  // Created lazily on first use below, not eagerly here — the argument to
  // useRef(...) would otherwise be evaluated (and discarded) every render.
  const queueRef = React.useRef<ReturnType<typeof createTaskQueue> | null>(
    null
  );

  return React.useCallback(
    ({ files, origin, targetNodeId, extraRejected = [] }: ImportMediaArgs) => {
      if (
        writerStatus !== "owner" ||
        mediaImportKind === undefined ||
        preparation?.isBlocked()
      ) {
        return;
      }
      const definition = registry.definitions.get(mediaImportKind);
      if (!definition) {
        return;
      }
      const textDefinition =
        textImportKind === undefined
          ? undefined
          : registry.definitions.get(textImportKind);
      const modelDefinition =
        modelImportKind === undefined
          ? undefined
          : registry.definitions.get(modelImportKind);

      const existingNodes = reactFlow.getNodes();
      const plan = planMediaImport({
        files,
        origin,
        nodes: existingNodes,
        targetNodeId,
        // A targeted drop fills that one node, so only a drop on open canvas
        // can create a text editor.
        acceptText: textDefinition !== undefined && targetNodeId === undefined,
        // Likewise a 3D Object: a drop on a media node fills it with media.
        acceptModel:
          modelDefinition !== undefined && targetNodeId === undefined,
      });
      const message = mediaRejectionMessage([
        ...extraRejected,
        ...plan.rejected,
      ]);
      if (message !== null) {
        notify?.(message);
      }
      if (plan.accepted.length === 0) {
        return;
      }
      const finish = preparation?.begin("file imports");
      if (finish === null) {
        return;
      }
      let failure: Error | undefined;
      const reportFailure = (message: string) => {
        failure = new Error(message);
        notify?.(message);
      };

      // The targeted node keeps its id and its place; the rest are new.
      const entries: ImportEntry[] = plan.accepted.map((file, index) => ({
        id:
          index === 0 && targetNodeId !== undefined
            ? targetNodeId
            : crypto.randomUUID(),
        file,
        kind: plan.kinds[index],
        position: plan.positions[index],
      }));

      // Commits the batch to the canvas inside one `record` step. Runs at
      // once for a media-only batch, and after the text files are read for
      // any other. A single-file drop on a media node only patches that
      // node's `media`, which is not on the allow-list, so `record` closes
      // an empty patch here and pushes no step.
      const place = (
        placed: readonly ImportEntry[],
        texts: ReadonlyMap<string, string>
      ) => {
        let pending: Promise<void> | undefined;
        record(
          "Import",
          () => {
            if (placed.length === 0) {
              return;
            }
            const nodeIds = placed.map((entry) => entry.id);
            const createdIds = nodeIds.filter((id) => id !== targetNodeId);
            const added = placed
              .filter((entry) => entry.id !== targetNodeId)
              .map((entry) => {
                if (entry.kind === "text" && textDefinition !== undefined) {
                  return mergeNodeDataPatch(
                    createFlowNode(textDefinition, entry.id, entry.position),
                    {
                      value: texts.get(entry.id) ?? "",
                      name: fileNameToNodeName(entry.file.name) ?? "",
                    }
                  );
                }
                return entry.kind === "model" && modelDefinition !== undefined
                  ? createFlowNode(modelDefinition, entry.id, entry.position)
                  : createFlowNode(definition, entry.id, entry.position);
              });

            let frameId =
              plan.joinFrameId ??
              (nodeIds.length > 1 ? crypto.randomUUID() : null);

            // Whether a *new* frame may be created is decided here, before the
            // canvas is touched, using the same authority groupNodesByIds uses
            // internally — so the two can never disagree. This cannot be learned
            // by reading reactFlow.getNodes() again below: setNodes only lands
            // through React Flow's batch queue, which drains in a layout effect on
            // the next render, so a synchronous read here would still see the
            // pre-import snapshot and find none of `added` in it. The prospective
            // member list is assembled instead from data already in hand —
            // `added` for new nodes, `existingNodes` for a targeted node that
            // keeps its place.
            if (plan.joinFrameId === null && frameId !== null) {
              const addedById = new Map(added.map((node) => [node.id, node]));
              const prospectiveMembers: Node[] = [];
              for (const id of nodeIds) {
                const member =
                  addedById.get(id) ??
                  existingNodes.find((node) => node.id === id);
                if (member !== undefined) {
                  prospectiveMembers.push(member);
                }
              }
              if (canGroupSelection(prospectiveMembers) !== null) {
                frameId = null;
              }
            }
            const committedFrameId = frameId;

            // Everything above only plans; this is the one write that actually
            // touches the canvas, so concatenating `added` and (when a new frame
            // is due) grouping happen in the same updater — never a plain array,
            // so every write composes through the queue instead of replacing it.
            reactFlow.setNodes((nodes) => {
              const withAdded = nodes.concat(added);
              if (plan.joinFrameId !== null) {
                const frame = withAdded.find(
                  (node) => node.id === plan.joinFrameId
                );
                if (!frame) {
                  return withAdded;
                }
                const memberSet = new Set(createdIds);
                const attached = withAdded.map((node) =>
                  memberSet.has(node.id) ? attachNodeToFrame(node, frame) : node
                );
                return refitFrame(orderParentsFirst(attached), frame.id);
              }
              if (committedFrameId !== null) {
                const result = groupNodesByIds(
                  withAdded,
                  committedFrameId,
                  nodeIds
                );
                // The refusal was already ruled out above via the same
                // canGroupSelection authority, so this always succeeds; the
                // fallback only guards against the two ever drifting apart.
                return result.refusal === null ? result.nodes : withAdded;
              }
              return withAdded;
            });
            if (committedFrameId !== null && plan.joinFrameId === null) {
              startNameEditing(committedFrameId);
            }

            // Counted over accepted images, not created nodes: nine files must
            // behave the same whether they land on the pane or on a node.
            const visionEligible = placed.filter((entry) =>
              entry.file.type.startsWith("image/")
            ).length;
            for (const id of nodeIds) {
              clearVisionNamingSkip(id);
            }
            if (visionEligible > BATCH_VISION_NAMING_LIMIT) {
              skipVisionNaming(nodeIds);
            }

            // A text editor is complete once placed; media and models have
            // bytes to store.
            const mediaEntries = placed.filter(
              (entry) => entry.kind === "media" || entry.kind === "model"
            );
            if (mediaEntries.length === 0) {
              return;
            }

            const controller = new AbortController();
            beginMediaImport(
              mediaEntries.map((entry) => entry.id),
              controller
            );

            if (queueRef.current === null) {
              queueRef.current = createTaskQueue(MEDIA_STORE_CONCURRENCY);
            }
            const queue = queueRef.current;

            pending = (async () => {
              await Promise.all(
                mediaEntries.map(({ id: nodeId, file, kind }) =>
                  queue.run(async () => {
                    try {
                      const stored =
                        kind === "model"
                          ? await storeModelFile({ file, put: putMedia }).then(
                              ({ blob, model }) => ({
                                blob,
                                assetId: model.assetId,
                                patch: { model },
                              })
                            )
                          : await storeMediaFile({ file, put: putMedia }).then(
                              ({ blob, media }) => ({
                                blob,
                                assetId: media.assetId,
                                patch: { media },
                              })
                            );
                      if (
                        controller.signal.aborted ||
                        !reactFlow.getNode(nodeId)
                      ) {
                        return;
                      }
                      queryClient.setQueryData(
                        ["asset", stored.assetId],
                        stored.blob
                      );
                      reactFlow.setNodes((nodes) =>
                        nodes.map((node) =>
                          node.id === nodeId
                            ? mergeNodeDataPatch(node, stored.patch)
                            : node
                        )
                      );
                    } catch (error) {
                      if (controller.signal.aborted) {
                        return;
                      }
                      // Named per-file: a failure inside a batch of ten must say
                      // which file it was, not just that something failed. The
                      // node itself falls back to an empty dropzone rather than a
                      // per-node error state — see getMediaPhase.
                      reportFailure(
                        `${file.name}: ${getMediaStoreError(error)}`
                      );
                    } finally {
                      endMediaImport(nodeId);
                    }
                  })
                )
              );

              if (controller.signal.aborted || committedFrameId === null) {
                return;
              }
              // Cards GROW when their bytes decode, and nothing else reacts to
              // that resize, so the frame needs this refit to enclose them.
              reactFlow.setNodes((nodes) =>
                refitFrame(nodes, committedFrameId)
              );
            })();
          },
          { scope: ALL_SCOPE }
        );
        return pending;
      };

      const textEntries = entries.filter((entry) => entry.kind === "text");
      const run = async () => {
        if (textEntries.length === 0) {
          await place(entries, new Map());
          return;
        }
        const texts = await readTextEntries({
          entries: textEntries,
          canvasId,
          histories,
          notify: reportFailure,
        });
        await place(
          entries.filter(
            (entry) => entry.kind !== "text" || texts.has(entry.id)
          ),
          texts
        );
      };
      run().then(
        () => finish?.(failure),
        () => {
          const message =
            "Could not finish importing files. Check the canvas before trying again.";
          reportFailure(message);
          finish?.(failure);
        }
      );
    },
    [
      canvasId,
      histories,
      mediaImportKind,
      modelImportKind,
      notify,
      preparation,
      putMedia,
      queryClient,
      reactFlow,
      record,
      registry,
      textImportKind,
      writerStatus,
    ]
  );
}
