import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandBlock,
  Node,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import { ChevronDown } from "@splayflo/uikit/icons";
import {
  useNodeConnections,
  useReactFlow,
  useUpdateNodeInternals,
} from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import { fieldScope } from "@/canvasHistory/scopePresets";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { VIDEO_CLIPS_OUT } from "@/nodes/sequences/constants";
import type { SequencePair } from "@/nodes/sequences/types";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { isRecord } from "@/utils/isRecord";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { planSequenceClips } from "./planSequenceClips";
import { readSequenceClips, SEQUENCE_CLIPS } from "./readSequenceClips";
import { SequenceClipRow } from "./SequenceClipRow";

type SequenceClipOutputProps = {
  nodeId: string;
  pairs: readonly SequencePair[] | undefined;
  history: FlowLlmHistoryRecord | null;
  data: Record<string, unknown>;
  readOnly: boolean;
};

const EMPTY_PAIRS: readonly SequencePair[] = [];

export function SequenceClipOutput({
  nodeId,
  pairs: connectedPairs,
  history,
  data,
  readOnly,
}: SequenceClipOutputProps) {
  const canvasHistory = useCanvasHistory();
  const lease = useOptionalCanvasLease();
  const { setNodes, updateNodeData } = useReactFlow();
  const wired = useNodeConnections({
    handleType: "source",
    handleId: VIDEO_CLIPS_OUT,
  });
  const connected = connectedPairs !== undefined;
  const outputVisible = connected || wired.length > 0;
  const pairs = connectedPairs ?? EMPTY_PAIRS;
  const updateNodeInternals = useUpdateNodeInternals();
  React.useLayoutEffect(() => {
    updateNodeInternals(nodeId);
  }, [nodeId, outputVisible, updateNodeInternals]);
  const [open, setOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<string | null>(null);
  const plan = React.useMemo(
    () => planSequenceClips(pairs, history, data.clipTake, data.clipOverrides),
    [pairs, history, data.clipTake, data.clipOverrides]
  );
  const projected = readSequenceClips(data);
  React.useLayoutEffect(() => {
    if (!deepValueEqual(projected, plan.clips)) {
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, [SEQUENCE_CLIPS]: plan.clips } }
            : node
        )
      );
    }
  }, [nodeId, projected, plan.clips, setNodes]);
  React.useEffect(
    () => () => {
      setNodes((nodes) =>
        nodes.map((node) => {
          if (node.id !== nodeId || !(SEQUENCE_CLIPS in node.data)) {
            return node;
          }
          const next = { ...node.data };
          Reflect.deleteProperty(next, SEQUENCE_CLIPS);
          return { ...node, data: next };
        })
      );
    },
    [nodeId, setNodes]
  );

  if (!outputVisible) {
    return null;
  }

  const canChange = () =>
    !readOnly && (!lease || lease.status.get() === "owner");
  const selectCut = (value: string) => {
    if (!canChange()) {
      return;
    }
    const take = value === "latest" ? null : Number(value);
    canvasHistory.record(
      "Select clip cut",
      () => updateNodeData(nodeId, { clipTake: take }),
      { scope: fieldScope(nodeId, ["clipTake"]) }
    );
  };
  const selectClip = (overrideKey: string, value: string) => {
    if (!canChange()) {
      return;
    }
    canvasHistory.record(
      "Choose clip",
      () =>
        updateNodeData(nodeId, (node) => {
          const overrides = isRecord(node.data.clipOverrides)
            ? { ...node.data.clipOverrides }
            : {};
          if (value === "follow") {
            delete overrides[overrideKey];
          } else {
            overrides[overrideKey] = value;
          }
          return { clipOverrides: overrides };
        }),
      { scope: fieldScope(nodeId, ["clipOverrides"]) }
    );
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Node.OutputRow
        {...DATATYPE_SOCKETS["video-collection"]}
        handleId={VIDEO_CLIPS_OUT}
        isConnectable={connected && !readOnly}
        label="Ordered clips"
        socketState={socketStateForRow({
          isRunning: false,
          isWired: wired.length > 0,
        })}
        typeHint={
          pairs.length > 0
            ? `${plan.readyCount} of ${pairs.length} ready`
            : connected
              ? "Waiting for frame pairs"
              : "Connect frame pairs"
        }
      />
      {pairs.length > 0 && (
        <Collapsible
          className="nodrag nopan"
          onOpenChange={setOpen}
          open={open}
        >
          <CollapsibleTrigger className="min-h-9 text-section uppercase">
            Clip selection
            <ChevronDown aria-hidden className="size-3 transition-transform" />
          </CollapsibleTrigger>
          <CollapsibleContent
            className="overflow-visible data-[state=closed]:block"
            forceMount
          >
            <AnimatePresence initial={false}>
              {open && (
                <ExpandBlock key="clip-choices">
                  <div className="flex flex-col gap-2 pt-2">
                    {(plan.takes.length > 1 || plan.take !== null) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-meta text-muted-foreground">
                          Default take
                        </span>
                        <Select
                          disabled={readOnly}
                          onValueChange={selectCut}
                          value={String(plan.take ?? "latest")}
                        >
                          <SelectTrigger
                            aria-label="Default take"
                            className="w-auto"
                            size="xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="latest">
                              Latest per pair
                            </SelectItem>
                            {plan.takes.map((take) => (
                              <SelectItem key={take} value={String(take)}>
                                Take {take}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="divide-y divide-glass-inset-border">
                      {plan.rows.map((row) => (
                        <SequenceClipRow
                          key={row.pair.key}
                          onPreview={() =>
                            setPreview(
                              preview === row.pair.key ? null : row.pair.key
                            )
                          }
                          onSelect={selectClip}
                          preview={preview === row.pair.key}
                          readOnly={readOnly}
                          row={row}
                        />
                      ))}
                    </div>
                  </div>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
