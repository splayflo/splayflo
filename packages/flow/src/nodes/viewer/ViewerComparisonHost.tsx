import type { ImageComparisonSide, ViewerNodeProps } from "@splayflo/uikit";
import { useStore } from "@xyflow/react";
import * as React from "react";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import { replaceVersionComparison } from "@/nodes/replace/replaceVersionComparison";
import { useReplaceComparisonAssets } from "@/nodes/replace/useReplaceComparisonAssets";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import type { ResolveViewerComparisonOrigin } from "./comparisonTypes";

/** Mounted only for opted-in registries. Subscribes to the route, never all histories. */
export function ViewerComparisonHost({
  resolveOrigin,
  sourceId,
  sourceHandle,
  versionId,
  value,
  assetId,
  pending = false,
  children,
}: {
  resolveOrigin: ResolveViewerComparisonOrigin;
  sourceId: string;
  sourceHandle: string;
  versionId?: string;
  value: unknown;
  assetId?: string;
  pending?: boolean;
  children: (comparison: ViewerNodeProps["comparison"]) => React.ReactNode;
}) {
  const canvasId = useFlowCanvasId();
  const origin = useStore(
    (store) =>
      resolveOrigin({
        nodes: store.nodes,
        edges: store.edges,
        sourceId,
        sourceHandle,
      }),
    (a, b) => JSON.stringify(a) === JSON.stringify(b)
  );
  const keys = React.useMemo(
    () => origin.nodeIds.map((id) => llmHistoryKey(canvasId, id)),
    [canvasId, origin]
  );
  const histories = useStoreSlice(
    $flowLlmHistories,
    (all) => pickRecordKeys(all, keys),
    shallowEqualRecords
  );
  const record = origin.ownerId
    ? histories[llmHistoryKey(canvasId, origin.ownerId)]
    : undefined;
  const version = record
    ? versionId && origin.gallery
      ? record.versions.find((entry) => entry.id === versionId)
      : selectedLlmHistoryVersion(record)
    : null;
  const descriptor =
    origin.ownerId && version
      ? replaceVersionComparison(origin.ownerId, version)
      : null;
  const matches =
    descriptor &&
    descriptor.after.assetId === assetId &&
    ((versionId && origin.gallery) ||
      descriptor.after.assetId === origin.assetId);
  const comparison = matches ? descriptor : null;
  const [active, setActive] = React.useState(false);
  const [side, setSide] = React.useState<ImageComparisonSide>("after");
  const retained = React.useRef(comparison);
  React.useLayoutEffect(() => {
    if (comparison) {
      retained.current = comparison;
    }
  }, [comparison]);
  const previous = retained.current;
  const previousHistory = previous
    ? histories[llmHistoryKey(canvasId, previous.nodeId)]
    : undefined;
  const holding =
    previous &&
    origin.nodeIds.includes(previous.nodeId) &&
    previousHistory?.versions.some(
      (entry) => entry.id === previous.versionId
    ) &&
    (pending ||
      (value !== undefined && descriptor && origin.ownerId === previous.nodeId))
      ? previous
      : null;
  const requested = comparison ?? holding;
  const assets = useReplaceComparisonAssets(active ? requested : null);
  const shown = assets.comparison;
  return children(
    comparison || (active && holding)
      ? {
          active,
          onActiveChange: (next) => {
            setActive(next);
            setSide("after");
          },
          image: shown
            ? {
                pairKey: shown.key,
                before: shown.before
                  ? { ...shown.before, ...assets.before }
                  : null,
                after: { ...shown.after, ...assets.after },
                afterLabel: `After · v${shown.versionNumber}`,
                selectedSide: side,
                onSideChange: setSide,
                pending: assets.pending || !comparison,
                onPairReady: assets.onPairReady,
              }
            : null,
        }
      : undefined
  );
}
