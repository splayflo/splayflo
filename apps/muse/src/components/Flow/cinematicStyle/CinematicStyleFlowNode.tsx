import { useStore as useNanoStore } from "@nanostores/react";
import {
  $flowLlmCompletions,
  $flowRuns,
  fieldScope,
  isRecord,
  mergeNodeDataPatch,
  NodeCloseButton,
  type NodeRunOutcome,
  recordFlowRun,
  useAssetUrl,
  useCanvasHistory,
  useNodeName,
  usePublishNodeState,
  useRegisterNodeRunner,
  useUpdateNodeData,
} from "@splayflo/flow";
import { CinematicStyleNode, type PickedColor } from "@splayflo/uikit";
import {
  type NodeProps,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import { useCallback, useEffect } from "react";
import {
  CINEMATIC_STYLE_IMAGE_HANDLE,
  CINEMATIC_STYLE_OUT_HANDLE,
} from "@/components/Flow/constants";
import { CINEMATIC_STYLE_NOTICES, CINEMATIC_STYLE_PRESETS } from "./constants";
import { deriveCinematicStyle } from "./utils/deriveCinematicStyle";
import { resolveCinematicStyleImage } from "./utils/resolveCinematicStyleImage";

const HANDLES = {
  image: CINEMATIC_STYLE_IMAGE_HANDLE,
  style: CINEMATIC_STYLE_OUT_HANDLE,
};

export function CinematicStyleFlowNode({ id, data, dragging }: NodeProps) {
  const reactFlow = useReactFlow();
  const history = useCanvasHistory();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, "cinematicStyle", data).titleProps;

  const imageEdge = useNodeConnections({
    handleType: "target",
    handleId: CINEMATIC_STYLE_IMAGE_HANDLE,
  })[0];
  const [imageSource] = useNodesData(imageEdge ? [imageEdge.source] : []);
  const runs = useNanoStore($flowRuns);
  const completions = useNanoStore($flowLlmCompletions);
  const image = resolveCinematicStyleImage(
    imageSource,
    imageEdge?.sourceHandle,
    runs,
    completions
  );
  const imageUrl = useAssetUrl(image?.assetId);

  const derived = deriveCinematicStyle({ data, imageAssetId: image?.assetId });
  const { settings } = derived;
  usePublishNodeState(id, derived.state);

  // Publish on every render without waiting for a run. The equality guard
  // breaks the setNodes -> re-render -> effect loop.
  useEffect(() => {
    if (data.value !== derived.value) {
      updateData({ value: derived.value });
    }
  });

  // The runner re-reads the canvas rather than closing over render values: in
  // a cascade two runners execute back-to-back with no re-render between.
  const handleRun = useCallback((): Promise<NodeRunOutcome> => {
    const self = reactFlow.getNode(id);
    const fresh = deriveCinematicStyle({
      data: self && isRecord(self.data) ? self.data : {},
    });
    if (fresh.value === "") {
      return Promise.resolve({
        ok: false,
        error: "Choose a preset or pick colors from a picture",
      });
    }
    updateData({ value: fresh.value });
    recordFlowRun({
      nodeId: id,
      kind: "cinematicStyle",
      ranAt: Date.now(),
      payload: "",
    });
    return Promise.resolve({ ok: true });
  }, [id, reactFlow, updateData]);
  useRegisterNodeRunner(id, handleRun);

  let imageNotice: string | undefined;
  if (imageEdge && !image) {
    imageNotice = CINEMATIC_STYLE_NOTICES.waiting;
  } else if (image && imageUrl.blobPending) {
    imageNotice = CINEMATIC_STYLE_NOTICES.loading;
  } else if (image && !imageUrl.hasBlob) {
    imageNotice = CINEMATIC_STYLE_NOTICES.missing;
  } else if (derived.imageStale) {
    imageNotice = CINEMATIC_STYLE_NOTICES.stale;
  }

  const styleWired =
    useNodeConnections({
      handleType: "source",
      handleId: CINEMATIC_STYLE_OUT_HANDLE,
    }).length > 0;

  return (
    <CinematicStyleNode
      handles={HANDLES}
      headerActions={<NodeCloseButton />}
      image={
        image
          ? {
              src: imageUrl.src,
              name: image.name,
              width: image.width,
              height: image.height,
            }
          : undefined
      }
      imageNotice={imageNotice}
      imagePoints={settings.imagePoints}
      imageWired={imageEdge !== undefined}
      lifted={dragging}
      naming={naming}
      onImagePointsChange={(imagePoints: PickedColor[]) =>
        history.record(
          "Picked colors",
          () =>
            updateData({
              imagePoints,
              imageAssetId: image?.assetId ?? settings.imageAssetId,
            }),
          { scope: fieldScope(id, ["imagePoints", "imageAssetId"]) }
        )
      }
      onPresetChange={(presetId) =>
        history.record(
          "Style preset",
          () => updateData({ presetId, presetColors: null }),
          { scope: fieldScope(id, ["presetId", "presetColors"]) }
        )
      }
      onPresetColorsChange={(presetColors) =>
        history.record("Palette colors", () => updateData({ presetColors }), {
          scope: fieldScope(id, ["presetColors"]),
        })
      }
      onRestyleChange={(restyle) =>
        history.record("Restyle switch", () => updateData({ restyle }), {
          scope: fieldScope(id, ["restyle"]),
        })
      }
      onSourceChange={(source) =>
        history.record("Palette source", () => updateData({ source }), {
          scope: fieldScope(id, ["source"]),
        })
      }
      presetColors={derived.presetColors}
      presetEdited={derived.presetEdited}
      presetId={settings.presetId}
      presetMissing={derived.presetMissing}
      presets={CINEMATIC_STYLE_PRESETS}
      restyle={settings.restyle}
      source={settings.source}
      state={derived.state}
      styleWired={styleWired}
    />
  );
}
