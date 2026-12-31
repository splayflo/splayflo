import {
  $flowLlmCompletions,
  $flowRuns,
  ABORTED_ERROR,
  type FlowStorage,
  fieldScope,
  isRecord,
  mergeNodeDataPatch,
  NodeCloseButton,
  type NodeRunOutcome,
  socketStateForRow,
  useCanvasHistory,
  useFlowStorage,
  useNodeName,
  usePublishNodeState,
  useRegisterNodeRunner,
  useUpdateNodeData,
} from "@splayflo/flow";
import {
  AnimatePresence,
  cn,
  ExpandBlock,
  Node,
  Slider,
} from "@splayflo/uikit";
import {
  isCancelledError,
  QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type NodeProps,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import { useCallback, useId, useLayoutEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { museResolveSourcePayload } from "@/components/Flow/llm/museResolveSourcePayload";
import {
  MAX_SWATCH_COUNT,
  MIN_SWATCH_COUNT,
  PALETTE_EXTRACTOR_KIND,
  PALETTE_IMAGE_IN,
  PALETTE_MARKDOWN_OUT,
} from "./constants";
import { extractPalette } from "./extractPalette";
import { paletteToMarkdown } from "./paletteToMarkdown";
import { readPaletteInput } from "./readPaletteInput";
import { readSwatchCount } from "./readSwatchCount";

const MAX_SAMPLE_EDGE = 160;
const CHOOSE_SINGLE_IMAGE = "Choose a single image from the source.";
const UNREADABLE_IMAGE = "Could not read this image.";

function inputOnWire(
  source: { id: string; data: unknown } | undefined,
  handle: string | null | undefined
): ReturnType<typeof readPaletteInput> {
  if (!(source && isRecord(source.data))) {
    return { status: "waiting" };
  }
  return readPaletteInput(
    museResolveSourcePayload(
      { id: source.id, data: source.data },
      handle,
      $flowRuns.get(),
      $flowLlmCompletions.get()
    )
  );
}

function paletteQuery(
  getMedia: FlowStorage["media"]["get"],
  assetCache: QueryClient,
  assetId: string | undefined
) {
  return queryOptions<string[] | null>({
    queryKey: ["palette", assetId],
    // This computation can proceed offline with an image already on the device.
    networkMode: "always",
    gcTime: 0,
    staleTime: (query) =>
      query.state.data === null ? 0 : Number.POSITIVE_INFINITY,
    retry: false,
    queryFn: async ({ signal }) => {
      if (assetId === undefined) {
        return null;
      }
      const blob = await getMedia(assetId);
      signal.throwIfAborted();
      if (!blob) {
        return null;
      }

      const image = await createImageBitmap(blob);
      try {
        signal.throwIfAborted();
        const scale = Math.min(
          1,
          MAX_SAMPLE_EDGE / Math.max(image.width, image.height)
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Could not read image pixels.");
        }
        // Keep sampled pixels instead of blending neighboring colors.
        context.imageSmoothingEnabled = false;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const swatches = extractPalette(pixels.data, MAX_SWATCH_COUNT);

        // Media may have cached a miss before these bytes were available.
        const queryKey = ["asset", assetId];
        const filter = { queryKey, exact: true };
        const queries = assetCache.getQueryCache();
        const cached = queries.find<Blob | null>(filter);
        if (cached && !cached.state.data) {
          await assetCache.cancelQueries(filter);
          // Repair the same live entry even if the palette was disconnected.
          if (queries.find<Blob | null>(filter) === cached) {
            assetCache.setQueryData<Blob | null>(queryKey, (current) =>
              current ? undefined : blob
            );
          }
        }
        signal.throwIfAborted();
        return swatches;
      } finally {
        image.close();
      }
    },
  });
}

export function PaletteExtractorFlowNode({ id, data, dragging }: NodeProps) {
  const flow = useReactFlow();
  const { get: getMedia } = useFlowStorage().media;
  const assetCache = useQueryClient();
  // Share an in-flight decode with the runner, scoped to this card and storage.
  const client = useMemo(() => new QueryClient(), [getMedia]);
  const history = useCanvasHistory();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, PALETTE_EXTRACTOR_KIND, data).titleProps;
  const countId = useId();
  const incoming = useNodeConnections({
    handleType: "target",
    handleId: PALETTE_IMAGE_IN,
  });
  const edge = incoming.length === 1 ? incoming[0] : undefined;
  const [source] = useNodesData(edge ? [edge.source] : []);
  const input = inputOnWire(source, edge?.sourceHandle);
  const image = input.status === "image" ? input.image : undefined;
  const outWired =
    useNodeConnections({ handleType: "source", handleId: PALETTE_MARKDOWN_OUT })
      .length > 0;
  const count = readSwatchCount(data.swatchCount);
  const [draft, setDraft] = useState<{ from: number; count: number }>();
  const displayedCount = draft?.from === count ? draft.count : count;

  const palette = useQuery(
    {
      ...paletteQuery(getMedia, assetCache, image?.assetId),
      enabled: image !== undefined,
    },
    client
  );
  const swatches = palette.data?.slice(0, count) ?? [];
  const value = paletteToMarkdown(swatches);
  const nodeState = value ? "complete" : incoming.length ? "ready" : "idle";
  usePublishNodeState(id, nodeState);

  // The key changes with the bytes. A pending or replaced image clears the
  // published output before paint, and a late decode only updates its own key.
  useLayoutEffect(() => {
    if ((data.value ?? "") !== value) {
      updateData({ value });
    }
  }, [data.value, updateData, value]);

  // Cascades can produce a new upstream image before this card re-renders.
  const run = useCallback(async (): Promise<NodeRunOutcome> => {
    function currentInput() {
      const edges = flow
        .getEdges()
        .filter(
          ({ target, targetHandle }) =>
            target === id && targetHandle === PALETTE_IMAGE_IN
        );
      const wire = edges.length === 1 ? edges[0] : undefined;
      return inputOnWire(wire && flow.getNode(wire.source), wire?.sourceHandle);
    }

    const start = currentInput();
    if (start.status === "multiple") {
      return { ok: false, error: CHOOSE_SINGLE_IMAGE };
    }
    if (start.status !== "image") {
      return { ok: false, error: "Connect one readable image." };
    }
    const { assetId } = start.image;
    const startCount = readSwatchCount(flow.getNode(id)?.data.swatchCount);
    const isCurrent = () => {
      const current = currentInput();
      const node = flow.getNode(id);
      return (
        node?.data.kind === PALETTE_EXTRACTOR_KIND &&
        current.status === "image" &&
        current.image.assetId === assetId &&
        readSwatchCount(node.data.swatchCount) === startCount
      );
    };
    let sampled: string[] | null;
    try {
      sampled = await client.fetchQuery(
        paletteQuery(getMedia, assetCache, assetId)
      );
    } catch (error) {
      return {
        ok: false,
        error:
          isCancelledError(error) || !isCurrent()
            ? ABORTED_ERROR
            : UNREADABLE_IMAGE,
      };
    }
    if (!isCurrent()) {
      return { ok: false, error: ABORTED_ERROR };
    }
    if (sampled === null) {
      return { ok: false, error: UNREADABLE_IMAGE };
    }
    if (sampled.length === 0) {
      return { ok: false, error: "This image has no visible colors." };
    }
    const markdown = paletteToMarkdown(sampled.slice(0, startCount));
    flushSync(() => updateData({ value: markdown }));
    return { ok: true };
  }, [assetCache, client, flow, getMedia, id, updateData]);
  useRegisterNodeRunner(id, run);

  const canRetry =
    image !== undefined &&
    (palette.data === null ||
      palette.isError ||
      (palette.isFetching && palette.errorUpdatedAt > 0));
  let status: string | undefined;
  if (!incoming.length || incoming.length > 1) {
    status = "Connect one image.";
  } else if (input.status === "multiple") {
    status = CHOOSE_SINGLE_IMAGE;
  } else if (!image) {
    status = "Waiting for an image.";
  } else if (palette.isFetching && !palette.data) {
    status = "Reading image colors…";
  } else if (canRetry) {
    status = UNREADABLE_IMAGE;
  } else if (palette.data && swatches.length === 0) {
    status = "This image has no visible colors.";
  }

  return (
    <Node className="w-80" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="wired"
          handleId={PALETTE_IMAGE_IN}
          label="Image"
          required
          shape="diamond"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: incoming.length > 0,
          })}
          subtype="raster"
          wiredValue={
            incoming.length === 0
              ? "No image connected"
              : incoming.length > 1 || input.status === "multiple"
                ? "Multiple images"
                : image?.name
          }
        />
      </Node.Section>

      <Node.Section className="nodrag nopan">
        <div>
          <div className="flex items-center justify-between gap-2 text-meta">
            <span className="text-muted-foreground" id={countId}>
              Swatch count
            </span>
            <span aria-hidden="true" className="font-mono tabular-nums">
              {displayedCount}
            </span>
          </div>
          <Slider
            aria-labelledby={countId}
            max={MAX_SWATCH_COUNT}
            min={MIN_SWATCH_COUNT}
            onValueChange={([next]) =>
              setDraft({ from: count, count: readSwatchCount(next) })
            }
            onValueCommit={([next]) => {
              setDraft(undefined);
              if (next === undefined || next === count) {
                return;
              }
              history.record(
                "Change swatch count",
                () => updateData({ swatchCount: readSwatchCount(next) }),
                { scope: fieldScope(id, ["swatchCount"]) }
              );
            }}
            step={1}
            value={[displayedCount]}
          />
        </div>

        <div className="min-h-24">
          <output
            className={cn(
              "text-meta text-muted-foreground",
              !status && "sr-only"
            )}
          >
            {status}
          </output>
          <AnimatePresence initial={false} mode="wait">
            {canRetry ? (
              <ExpandBlock className="pt-2" key="retry">
                <Node.Action
                  disabled={palette.isFetching}
                  onClick={() => {
                    palette.refetch().catch(() => undefined);
                  }}
                  shape="text"
                >
                  Retry image
                </Node.Action>
              </ExpandBlock>
            ) : swatches.length > 0 ? (
              <ul
                aria-label="Extracted palette"
                className="grid grid-cols-4 gap-2"
                key="swatches"
              >
                {swatches.map((hex) => (
                  <li className="grid gap-1" key={hex}>
                    <svg
                      aria-hidden="true"
                      className="h-6 w-full rounded-field border border-border"
                    >
                      <rect fill={hex} height="100%" width="100%" />
                    </svg>
                    <code className="font-mono text-foreground text-xs">
                      {hex}
                    </code>
                  </li>
                ))}
              </ul>
            ) : null}
          </AnimatePresence>
        </div>
      </Node.Section>

      <Node.Section>
        <Node.OutputRow
          handleId={PALETTE_MARKDOWN_OUT}
          label="Markdown"
          shape="circle"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
          subtype="text"
        />
      </Node.Section>
    </Node>
  );
}
