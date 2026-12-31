import { toast } from "@splayflo/uikit";
import * as React from "react";
import { nameImageDataUrl } from "@/assets/nameImageDataUrl";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { useFlowLeavePreparation } from "@/editor/FlowPersistenceContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { FlowStorage } from "@/storage/types";
import { $flowKindTitles } from "@/stores/flowKindTitles";
import {
  type NameRequest,
  type NameRequestSource,
  nameAdapter,
} from "@/stores/flowNameAdapter";
import {
  $flowNameEditing,
  startNameEditing,
  stopNameEditing,
} from "@/stores/flowNameEditing";
import {
  $flowNameHighlights,
  clearNameArrived,
  markNameArrived,
} from "@/stores/flowNameHighlights";
import { refreshModelCatalog } from "@/stores/modelCatalog";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";

/**
 * Exactly what `Node.Title` takes. Anything else in here would reach the
 * title's root div: `Node.Title` forwards the props it does not name, and a
 * JSX spread skips TypeScript's excess-property check.
 */
export type NodeNameProps = {
  draftName?: string;
  name: string;
  kind: string;
  isEditing: boolean;
  onDraftNameChange: (draftName: string | undefined) => void;
  onIsEditingChange: (editing: boolean) => void;
  onCommit: (next: string) => void;
  highlight: boolean;
};

export type NodeName = {
  /** Spread onto `Node.Title`, or pass as a preset's `naming`. */
  titleProps: NodeNameProps;
  /** True while an AI name request for this node is in flight. */
  isNaming: boolean;
  /**
   * Asks the published adapter for a name. The request belongs to the node, not
   * to the button that starts it: closing the editor — by clicking away, which
   * saves — must not cancel a name already on its way.
   */
  requestName: (request: NameRequestSource) => void;
};

/** Resolves an image asset to a downscaled data url; null when it is gone. */
async function toNamePayload(
  request: NameRequestSource,
  getMedia: FlowStorage["media"]["get"]
): Promise<Omit<NameRequest, "kind"> | null> {
  if (!("imageAssetId" in request)) {
    return request;
  }
  const blob = await getMedia(request.imageAssetId);
  if (!blob) {
    return null;
  }
  return { imageDataUrl: await nameImageDataUrl(blob) };
}

export function useNodeName(
  nodeId: string,
  nodeType: string,
  data: Record<string, unknown>,
  canWrite?: () => boolean
): NodeName {
  const updateData = useUpdateNodeData(nodeId, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const preparation = useFlowLeavePreparation();
  const { get: getMedia } = useFlowStorage().media;
  const kindTitle = useStoreSlice(
    $flowKindTitles,
    (titles) => titles[nodeType] ?? nodeType
  );
  const isEditing = useStoreSlice($flowNameEditing, (editing) =>
    editing.has(nodeId)
  );
  const highlight = useStoreSlice($flowNameHighlights, (highlights) =>
    highlights.has(nodeId)
  );
  const name = typeof data.name === "string" ? data.name : "";
  const [draftName, setDraftName] = React.useState<string | undefined>();

  const onIsEditingChange = React.useCallback(
    (editing: boolean) => {
      if (editing) {
        if (canWrite && !canWrite()) {
          return;
        }
        startNameEditing(nodeId);
      } else {
        stopNameEditing(nodeId);
      }
    },
    [nodeId, canWrite]
  );

  const onCommit = React.useCallback(
    (next: string) => {
      if (canWrite && !canWrite()) {
        return;
      }
      const normalized = next.trim();
      setDraftName(undefined);
      const patch = { name: normalized, nameCleared: normalized === "" };
      if (normalized === name) {
        // A blur on the auto-opened field of a new frame commits the same
        // name and only flips `nameCleared`. That is not a user edit, and a
        // step for it would make the first Cmd+Z after a Group look dead.
        updateData(() => (canWrite && !canWrite() ? {} : patch));
        return;
      }
      history.record(
        "Rename",
        () => updateData(() => (canWrite && !canWrite() ? {} : patch)),
        {
          scope: fieldScope(nodeId, ["name", "nameCleared"]),
        }
      );
    },
    [history, name, nodeId, updateData, canWrite]
  );

  const [isNaming, setIsNaming] = React.useState(false);
  const controller = React.useRef<AbortController | null>(null);
  const editingRef = React.useRef(isEditing);
  editingRef.current = isEditing;

  React.useEffect(
    () => () => {
      controller.current?.abort();
    },
    []
  );

  const requestName = React.useCallback(
    (request: NameRequestSource) => {
      if (canWrite && !canWrite()) {
        return;
      }
      const adapter = nameAdapter();
      if (!adapter) {
        return;
      }
      const input =
        "imageAssetId" in request || request.imageDataUrl !== undefined
          ? "image"
          : "text";
      const route = adapter.route?.(input);
      if (route?.reason) {
        return;
      }
      const finish = preparation?.begin("node naming");
      if (finish === null) {
        return;
      }
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      // Set before the asset is read, so the spinner covers the decode too.
      setIsNaming(true);

      const run = async () => {
        try {
          const payload = await toNamePayload(request, getMedia);
          if (current.signal.aborted || (canWrite && !canWrite())) {
            return;
          }
          const live = adapter.route?.(input);
          if (
            !payload ||
            nameAdapter() !== adapter ||
            live?.reason ||
            route?.modelRef !== live?.modelRef ||
            route?.mock !== live?.mock
          ) {
            throw new Error("Naming input or route is unavailable");
          }
          const generated = await adapter(
            { kind: kindTitle, ...payload },
            current.signal
          );
          if (current.signal.aborted || (canWrite && !canWrite())) {
            return;
          }
          if (editingRef.current) {
            setDraftName(generated);
            return;
          }
          // The editor closed while the request was out: the name still lands,
          // straight onto the node, and flashes like an auto-name would. It is
          // not recorded -- the user never typed it, and it arrives whenever
          // the request returns, which is not where a step belongs.
          updateData(() =>
            canWrite && !canWrite()
              ? {}
              : { name: generated, nameCleared: false }
          );
          markNameArrived(nodeId);
        } catch {
          if (
            !current.signal.aborted &&
            adapter.route &&
            (!canWrite || canWrite())
          ) {
            toast.error("Couldn’t suggest a name", {
              description:
                "Type a name or refresh the model list and try again.",
              action: { label: "Refresh models", onClick: refreshModelCatalog },
            });
          }
        } finally {
          finish?.();
          if (controller.current === current) {
            controller.current = null;
            setIsNaming(false);
          }
        }
      };
      // run() handles every outcome internally, so it never rejects.
      run();
    },
    [getMedia, kindTitle, nodeId, preparation, updateData, canWrite]
  );

  const onDraftNameChange = React.useCallback((next: string | undefined) => {
    setDraftName(next);
  }, []);

  React.useEffect(() => {
    if (highlight) {
      clearNameArrived(nodeId);
    }
  }, [highlight, nodeId]);

  return {
    titleProps: {
      draftName,
      isEditing,
      kind: kindTitle,
      name,
      highlight,
      onDraftNameChange,
      onCommit,
      onIsEditingChange,
    },
    isNaming,
    requestName,
  };
}
