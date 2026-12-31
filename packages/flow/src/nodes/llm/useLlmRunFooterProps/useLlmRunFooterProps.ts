import type { NodeRunFooterProps } from "@splayflo/uikit";
import { $flowCascade } from "@/stores/flowCascade";
import { $flowLlmBatchProgress } from "@/stores/flowLlmBatchProgress";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

type UseLlmRunFooterPropsArgs = {
  nodeId: string;
  canRun: boolean;
  onRun: () => void;
  onStop?: () => void;
  running?: boolean;
  runningLabel?: string;
};

export function useLlmRunFooterProps(
  args: UseLlmRunFooterPropsArgs
): NodeRunFooterProps {
  // Per-node slices: these stores are keyed by node id, and reading them whole
  // re-rendered every footer on the canvas on any node's update.
  // Scalars, not the entry: the entry's `text` grows once per streamed token,
  // and the footer only shows a timestamp and a running flag.
  const lastRunAt = useStoreSlice(
    $flowLlmCompletions,
    (all) => all[args.nodeId]?.finishedAt ?? null
  );
  const isCascadeTarget = useStoreSlice($flowCascade, (cascade) =>
    cascade.cascades.some((entry) => entry.targetNodeId === args.nodeId)
  );
  const isLocked = useStoreSlice($flowCascade, (cascade) =>
    cascade.cascades.some((entry) => entry.lockedNodeIds.includes(args.nodeId))
  );
  const isRunning = isCascadeTarget;
  const batch = useStoreSlice(
    $flowLlmBatchProgress,
    (all) => all[args.nodeId] ?? null
  );
  const effectiveRunning =
    isRunning || (args.running ?? false) || batch !== null;

  return {
    lastRunAt,
    isRunning: effectiveRunning,
    canRun: args.canRun && !(effectiveRunning || isLocked),
    onRun: args.onRun,
    ...(args.onStop === undefined ? {} : { onStop: args.onStop }),
    runningLabel: args.runningLabel ?? "Streaming\u2026",
    ...(batch === null ? {} : { runProgress: batch }),
  };
}
