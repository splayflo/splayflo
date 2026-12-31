import {
  type ModelLook,
  type ModelNote,
  type ModelRect,
  type ModelStageModel,
  type ModelStageStatus,
  type ModelView,
  renderModelView,
} from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { useObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import { decodeMedia } from "@/media/decodeMedia";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { isRecord } from "@/utils/isRecord";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { MODEL_VIEW_MESSAGES } from "./constants";
import { readModelViewData } from "./readModelViewData";
import type { ImageRef, ModelRef } from "./types";
import { type ModelViewDrawing, useModelView } from "./useModelView";

export type ModelStageProps = {
  picture: {
    src: string;
    alt: string;
    frame?: { aspect: number; crop: ModelRect };
  } | null;
  status: ModelStageStatus | null;
  notes: readonly ModelNote[];
  model: ModelStageModel | null;
  view: ModelView;
  look: ModelLook;
  onViewChange: (view: ModelView) => void;
  onLookChange: (look: ModelLook) => void;
  onHistoryKey: (event: KeyboardEvent) => boolean;
  onOpenChange: (open: boolean) => void;
  /** A reader tab: nothing turns. */
  disabled: boolean;
};

/**
 * What Model View and 3D Object share: the model's file in the node's `model`
 * key, the angle, the View that draws itself in the owner tab, and the stage's
 * props. Only where the model comes from differs, so each node passes the one
 * its stage shows and the words for a stage with none.
 */
export function useModelStage({
  id,
  data,
  owner,
  shown,
  emptyStatus,
  render = renderModelView,
}: {
  id: string;
  data: Record<string, unknown>;
  owner: boolean;
  /** The model the stage shows: the stored one, or a reader's source. */
  shown: ModelRef | null;
  /** The stage's words while `shown` is null. */
  emptyStatus: ModelStageStatus | null;
  render?: typeof renderModelView;
}): {
  stored: ReturnType<typeof readModelViewData>;
  view: ModelViewDrawing;
  stage: ModelStageProps;
} {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const canvasDoc = useCanvasDoc();
  const { media } = useFlowStorage();
  const stored = readModelViewData(data);

  // The View draws itself in the owner tab (see useModelView).
  const [liveViewOut, setLiveViewOut] = React.useState(false);
  const readNow = React.useCallback(() => {
    const node = reactFlow.getNode(id);
    const now = readModelViewData(
      node !== undefined && isRecord(node.data) ? node.data : {}
    );
    return now.model === null
      ? null
      : {
          model: now.model,
          view: now.view,
          look: now.look,
          viewRender: now.viewRender,
          viewRenderKey: now.viewRenderKey,
        };
  }, [id, reactFlow]);
  const writeRender = React.useCallback(
    (
      picture: ImageRef,
      key: string,
      notes: readonly ModelNote[],
      crop: ModelRect
    ) =>
      updateData({
        viewRender: picture,
        viewRenderKey: key,
        viewNotes: [...notes],
        viewCrop: crop,
      }),
    [updateData]
  );
  const view = useModelView({
    media,
    model: stored.model,
    view: stored.view,
    look: stored.look,
    viewRender: stored.viewRender,
    viewRenderKey: stored.viewRenderKey,
    owner,
    liveViewOut,
    readNow,
    write: writeRender,
    render,
    decode: (blob) => decodeMedia(blob, "image"),
  });

  // One gesture in the live view is one write and one undo step.
  const changeView = (next: ModelView) => {
    history.record("Turn the model", () => updateData({ view: next }), {
      scope: fieldScope(id, ["view"]),
    });
  };
  // A light or shading picked is one write and one undo step, in the same
  // object history as the angle, so the live view's Cmd+Z takes it back too.
  const changeLook = (next: ModelLook) => {
    const label =
      next.light === stored.look.light ? "Shade the model" : "Light the model";
    history.record(label, () => updateData({ look: next }), {
      scope: fieldScope(id, ["look"]),
    });
  };
  const viewHistory = React.useMemo(
    () => canvasDoc.objectHistory(`${id}:view`),
    [canvasDoc, id]
  );
  const viewUndo = useObjectHistoryBinding(viewHistory);

  const viewPicture = useAssetUrl(stored.viewRender?.assetId);
  // Keyed on the file's own strings: a new ref object comes at every render,
  // and a new model reloads the live view.
  const shownAssetId = shown?.assetId;
  const shownMime = shown?.mime;
  const stageModel = React.useMemo(
    () =>
      shownAssetId === undefined || shownMime === undefined
        ? null
        : {
            bytes: async () => {
              const blob = await media.get(shownAssetId);
              if (blob === undefined) {
                throw new Error("The model file is not stored on this device");
              }
              return await blob.arrayBuffer();
            },
            mediaType: shownMime,
          },
    [media, shownAssetId, shownMime]
  );
  const status: ModelStageStatus | null = (() => {
    if (shown === null) {
      return emptyStatus;
    }
    if (view.failure !== null && view.failure.key === view.key) {
      return {
        text: `${MODEL_VIEW_MESSAGES.viewFailedPrefix}${view.failure.error}`,
        tone: "danger",
        action: owner
          ? { label: "Draw again", onPress: view.drawAgain }
          : undefined,
      };
    }
    if (!view.current && owner) {
      return { text: MODEL_VIEW_MESSAGES.rendering, tone: "muted" };
    }
    return null;
  })();

  return {
    stored,
    view,
    stage: {
      picture:
        viewPicture.src === undefined
          ? null
          : {
              src: viewPicture.src,
              alt: MODEL_VIEW_MESSAGES.viewAlt,
              // The View is drawn in a square frame.
              frame:
                stored.viewCrop === null
                  ? undefined
                  : { aspect: 1, crop: stored.viewCrop },
            },
      status,
      notes: stored.viewNotes,
      model: stageModel,
      view: stored.view,
      look: stored.look,
      onViewChange: changeView,
      onLookChange: changeLook,
      onHistoryKey: viewUndo.handleKey,
      onOpenChange: setLiveViewOut,
      disabled: !owner,
    },
  };
}
