import type { ViewerNodeProps } from "@splayflo/uikit";
import {
  MOTION_PATTERNS,
  Node,
  useMotionReduced,
  ViewerNode,
} from "@splayflo/uikit";
import { GalleryHorizontalEnd, RotateCw } from "@splayflo/uikit/icons";
import {
  type NodeProps,
  type NodeTypes,
  useNodeConnections,
  useNodesData,
  useStore,
} from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import type {
  CollectionItem,
  ResolveSourceCollectionFn,
} from "@/collections/types";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { StreamedText } from "@/llmStream/StreamedText";
import { useRunStreamSlots } from "@/llmStream/useRunStreamSlots";
import { CAPTURE_FRAME_OUT } from "@/nodes/captureFrame/constants";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { expectedMediaAspect } from "@/nodes/llm/expectedMediaAspect";
import { ANY_DATATYPE_SOCKET } from "@/registry/datatypeSockets.constants";
import { socketForDatatype } from "@/registry/socketForDatatype";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import type { CanvasHistories } from "@/storage/types";
import { useLeaseStatus } from "@/storage/useLeaseStatus";
import { $flowLlmBatchProgress } from "@/stores/flowLlmBatchProgress";
import {
  $flowLlmCompletions,
  type FlowLlmCompletion,
} from "@/stores/flowLlmCompletions";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import { $flowNodeStates } from "@/stores/flowNodeStates";
import { $flowRuns, type FlowRunResult } from "@/stores/flowRuns";
import { $flowTextEditorHistories } from "@/stores/flowTextEditorHistories";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import type { ResolveViewerComparisonOrigin } from "./comparisonTypes";
import { isViewerPayloadLease } from "./isViewerPayloadLease";
import { liveCollectionItems } from "./liveCollectionItems";
import {
  resolveViewerPayloadResolution,
  type ViewerPayloadResolution,
} from "./resolveViewerPayloadResolution";
import { stabilizeViewerResolution } from "./stabilizeViewerResolution";
import { useViewerCardFit } from "./useViewerCardFit";
import { ViewerComparisonHost } from "./ViewerComparisonHost";
import {
  type ViewerPassThroughConfig,
  ViewerPassThroughRow,
} from "./ViewerPassThroughRow";
import {
  type ResolvedSlide,
  type ResolvedThumb,
  viewerCollectionSlides,
} from "./viewerCollectionSlides";
import { getViewerNodeState } from "./viewerNodeDefinition";
import { viewerPayloadLease } from "./viewerPayloadLease";

export type ResolveViewerPayloadFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>,
  signal?: AbortSignal
) => unknown | undefined | Promise<unknown | undefined>;

export type ResolveViewerDatatypeFn = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string
) => string | undefined;

/**
 * Binds the generic viewer node body to a domain payload resolver. Parallel
 * to createViewerNodeDefinition (which owns the spec); this owns the UI.
 */
export function createViewerNode(config: {
  viewerDataHandle: string;
  allowReaderInspection?: boolean;
  handleDatatypes: Record<string, string>;
  resolvePayload: ResolveViewerPayloadFn;
  resolveDatatype?: ResolveViewerDatatypeFn;
  /** Render collection cursors and slides with their element's viewer. The pass-through keeps the wire type. */
  collectionItemDatatypes?: Readonly<Record<string, string>>;
  resolveComparisonOrigin?: ResolveViewerComparisonOrigin;
  resolveCollection?: ResolveSourceCollectionFn;
  resolveCollectionItemPayload?: (
    item: CollectionItem,
    signal?: AbortSignal
  ) => Promise<{ value: unknown; release?: () => void; assetId?: string }>;
  resolveCollectionItemThumb?: (
    item: CollectionItem,
    signal?: AbortSignal
  ) => Promise<{ thumbSrc?: string; heading?: string; release?: () => void }>;
  canSelectCollectionItem?: (
    sourceHandle: string | null | undefined
  ) => boolean;
  selectCollectionItem?: (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string | null | undefined,
    item: CollectionItem,
    histories: CanvasHistories
  ) => Promise<void>;
  /**
   * An output that passes on what the input carries: the source's cursor, in
   * gallery mode too, never the slide on show. Its handle goes to
   * `createViewerNodeDefinition` as well. Apps that pass none keep a viewer
   * with no output.
   */
  passThrough?: ViewerPassThroughConfig;
}): NodeTypes[string] {
  const datatypeOf = (
    sourceNode: { id: string; data: Record<string, unknown> } | null,
    sourceHandle: string
  ): string | null =>
    (sourceNode
      ? config.resolveDatatype?.(sourceNode, sourceHandle)
      : undefined) ??
    config.handleDatatypes[sourceHandle] ??
    null;

  function BoundViewerNode({ id, data, dragging }: NodeProps) {
    const reduced = useMotionReduced();
    const connections = useNodeConnections({
      handleType: "target",
      handleId: config.viewerDataHandle,
    });
    const first = connections.at(0) ?? null;
    const sourceNode = useNodesData(first?.source ?? "");
    const sourceHandle = first?.sourceHandle ?? null;
    const canvasId = useFlowCanvasId();
    const lease = useOptionalCanvasLease();
    const leaseStatus = useLeaseStatus();
    const reader =
      config.allowReaderInspection === true && leaseStatus !== "owner";

    // A viewer reads exactly one upstream node, so it subscribes to that one
    // entry. Reading these whole-record stores re-rendered every viewer on the
    // canvas once per streamed token of any node.
    const sourceIds = React.useMemo(
      () => (first ? [first.source] : []),
      [first]
    );
    const historyKeys = React.useMemo(
      () => sourceIds.map((nodeId) => llmHistoryKey(canvasId, nodeId)),
      [canvasId, sourceIds]
    );
    const runs = useStoreSlice(
      $flowRuns,
      (all) => pickRecordKeys(all, sourceIds),
      shallowEqualRecords
    );
    const completions = useStoreSlice(
      $flowLlmCompletions,
      (all) => pickRecordKeys(all, sourceIds),
      shallowEqualRecords
    );
    const llmHistories = useStoreSlice(
      $flowLlmHistories,
      (all) => pickRecordKeys(all, historyKeys),
      shallowEqualRecords
    );
    const textEditorHistories = useStoreSlice(
      $flowTextEditorHistories,
      (all) => pickRecordKeys(all, historyKeys),
      shallowEqualRecords
    );
    const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
    const { fitCardToMedia, stopFittingCard } = useViewerCardFit(id);
    const naming = useNodeName(id, "viewer", data).titleProps;
    const wireDatatype =
      sourceHandle === null ? null : datatypeOf(sourceNode, sourceHandle);
    const collectionItemDatatype =
      wireDatatype === null
        ? undefined
        : config.collectionItemDatatypes?.[wireDatatype];
    const datatype = collectionItemDatatype ?? wireDatatype;
    // A curated collection carries its chosen members even while its producer
    // is rendering other takes. Live run slots belong to the result socket.
    const streamSourceId = collectionItemDatatype ? "" : (first?.source ?? "");
    const runSlots = useRunStreamSlots(streamSourceId);
    const observedBatchTotal = useStoreSlice(
      $flowLlmBatchProgress,
      (all) => all[streamSourceId]?.total ?? 0
    );
    const batchTotal = reader ? 0 : observedBatchTotal;
    const batchLive = batchTotal > 0;

    // In a reader the source has no writer hook that projects the stored
    // history cursor into its node data or the completion store.
    const collectionItems = React.useMemo(
      () =>
        sourceNode && config.resolveCollection
          ? config.resolveCollection(
              sourceNode,
              sourceHandle,
              { llm: llmHistories, textEditor: textEditorHistories },
              canvasId
            )
          : [],
      [
        canvasId,
        config,
        llmHistories,
        sourceHandle,
        sourceNode,
        textEditorHistories,
      ]
    );
    const savedCursor = reader
      ? collectionItems.find((item) => item.selected === true)
      : undefined;
    const [captureRead, retryCaptureRead] = React.useReducer(
      (count: number) => count + 1,
      0
    );
    const nextResolution = React.useMemo<ViewerPayloadResolution>(() => {
      if (!(sourceNode && sourceHandle)) {
        return { kind: "sync", value: undefined };
      }
      if (reader) {
        // A render discarded by StrictMode can never acquire a local URL.
        return {
          kind: "deferred",
          load: async () => {
            if (savedCursor && config.resolveCollectionItemPayload) {
              const { value, release, assetId } =
                await config.resolveCollectionItemPayload(savedCursor);
              return release
                ? viewerPayloadLease(value, release, assetId)
                : value;
            }
            return config.resolvePayload(
              sourceNode,
              sourceHandle,
              runs,
              completions
            );
          },
        };
      }
      if (sourceHandle === CAPTURE_FRAME_OUT) {
        // A missing still can arrive independently of the History row.
        return {
          kind: "deferred",
          load: async (signal) =>
            config.resolvePayload(
              sourceNode,
              sourceHandle,
              runs,
              completions,
              signal
            ),
        };
      }
      return resolveViewerPayloadResolution(
        config.resolvePayload(sourceNode, sourceHandle, runs, completions)
      );
    }, [
      captureRead,
      completions,
      config,
      reader,
      runs,
      savedCursor,
      sourceHandle,
      sourceNode,
    ]);
    // The source node's whole `data` object is a memo dep, so unrelated edits
    // upstream (typing a prompt in an LLM node) recompute an equal payload.
    // Reusing the previous resolution keeps the render below prop-stable.
    const resolutionRef = React.useRef<ViewerPayloadResolution | null>(null);
    const resolution = stabilizeViewerResolution(
      resolutionRef.current,
      nextResolution
    );
    resolutionRef.current = resolution;

    const [asyncPayload, setAsyncPayload] = React.useState<{
      value: unknown | undefined;
      release?: () => void;
      assetId?: string;
    } | null>(null);
    // The resolution whose promise last settled. Until it is the current one,
    // `asyncPayload` still holds what an earlier resolution produced.
    const [settledResolution, setSettledResolution] =
      React.useState<ViewerPayloadResolution | null>(null);

    React.useEffect(() => {
      let active = true;
      if (resolution.kind === "sync") {
        setAsyncPayload(null);
        return () => {
          active = false;
        };
      }

      const settle = (resolved: unknown | undefined) => {
        const lease = isViewerPayloadLease(resolved) ? resolved : null;
        if (!active) {
          // Let go only when this resolution was replaced or the viewer
          // went. StrictMode runs the effect twice on one resolution, and
          // the second run, which settles with the same lease, shows it.
          if (
            resolution.kind === "deferred" ||
            !mountedRef.current ||
            resolutionRef.current !== resolution
          ) {
            lease?.release();
          }
          return;
        }
        setSettledResolution(resolution);
        if (lease) {
          setAsyncPayload({
            value: lease.value,
            release: lease.release,
            assetId: lease.assetId,
          });
          return;
        }
        // Equal re-resolutions (e.g. the same text) must not re-render.
        setAsyncPayload((prev) =>
          prev && Object.is(prev.value, resolved) ? prev : { value: resolved }
        );
      };

      const controller = new AbortController();
      const work =
        resolution.kind === "deferred"
          ? resolution.load(controller.signal)
          : resolution.promise;
      work.then(settle).catch(() => settle(undefined));

      return () => {
        active = false;
        controller.abort();
      };
    }, [resolution]);

    // A payload's lease is let go once a later payload is on show or the
    // viewer unmounts, after the commit that stops showing it, so a URL the
    // next payload shares is held by both across the swap and never revoked.
    React.useEffect(() => {
      const release = asyncPayload?.release;
      return () => release?.();
    }, [asyncPayload]);

    const payload =
      resolution.kind === "sync" ? resolution.value : asyncPayload?.value;
    const payloadSettled =
      resolution.kind === "sync" || settledResolution === resolution;

    const liveItems = React.useMemo(
      () =>
        reader || datatype === null
          ? []
          : liveCollectionItems(runSlots, datatype),
      [datatype, reader, runSlots]
    );
    const allItems = React.useMemo(() => {
      const merged: CollectionItem[] = [...liveItems];
      for (const item of collectionItems) {
        const existingIndex = merged.findIndex(
          (entry) => entry.versionId === item.versionId
        );
        if (existingIndex === -1) {
          merged.push(item);
        } else {
          merged[existingIndex] = item;
        }
      }
      return merged;
    }, [collectionItems, liveItems]);
    const liveKeys = React.useMemo(
      () =>
        new Set(
          allItems
            .filter((item) => "live" in item && item.live === true)
            .map((item) => item.versionId)
        ),
      [allItems]
    );
    // A run in flight outranks the committed payload. `startLlmCompletion` used
    // to blank that payload at run start, and the stream slot is only reachable
    // while it is undefined — so without this a node that had ever produced
    // output showed its previous answer for the whole run and never streamed.
    // The run-stream store is what actually knows a run is happening; inferring
    // it from the absence of committed output is what broke.
    const liveRun = !reader && runSlots.length > 0;
    const galleryEnabled =
      config.resolveCollection !== undefined && allItems.length > 1;
    const [readerMode, setReaderMode] = React.useState<"gallery" | "cursor">();
    const requestedMode = reader ? (readerMode ?? data.mode) : data.mode;
    const mode =
      galleryEnabled && (requestedMode === "gallery" || batchTotal > 1)
        ? "gallery"
        : "cursor";
    // A media run shows no output until it lands, so the viewer covers the
    // previous result instead of swapping it out under the person's eyes. The
    // cover stays until the payload the run produced has resolved: the source
    // reads `complete` before the new media is loaded, and dropping the cover
    // then would show the previous result once more.
    const sourceRunning = useStoreSlice(
      $flowNodeStates,
      (all) => all[first?.source ?? ""] === "running"
    );
    const pendingHeldRef = React.useRef(false);
    const mediaPending =
      !reader &&
      mode === "cursor" &&
      (datatype === "image" || datatype === "video" || datatype === "audio") &&
      (sourceRunning || (pendingHeldRef.current && !payloadSettled));
    pendingHeldRef.current = mediaPending;
    // The shape comes from the run's open job ledger, which is closed before
    // the new media has resolved. The cover keeps the shape it last knew
    // until it goes, so it does not fall back to filling the card just
    // before the result replaces it.
    const sourceData = sourceNode?.data;
    const heldAspectRef = React.useRef<
      { width: number; height: number } | undefined
    >(undefined);
    const ledgerAspect =
      mediaPending && sourceData ? expectedMediaAspect(sourceData) : undefined;
    const aspect = mediaPending
      ? (ledgerAspect ?? heldAspectRef.current)
      : undefined;
    heldAspectRef.current = aspect;
    const aspectWidth = aspect?.width;
    const aspectHeight = aspect?.height;
    const pending = React.useMemo(() => {
      if (!mediaPending) {
        return undefined;
      }
      return aspectWidth && aspectHeight
        ? { aspect: { width: aspectWidth, height: aspectHeight } }
        : {};
    }, [aspectHeight, aspectWidth, mediaPending]);
    const payloadRef = React.useRef(new Map<string, ResolvedSlide>());
    const thumbRef = React.useRef(new Map<string, ResolvedThumb>());
    const inFlightRef = React.useRef(new Set<string>());
    const captureRequests = React.useRef(new Map<string, AbortController>());
    // Keys declined because their run was still in flight. Both request
    // channels are edge-triggered on their key set — the strip's
    // IntersectionObserver, the track's rendered window — and a run commits
    // under the key it streamed under, so the live-to-committed transition
    // adds and removes no tile. Without this, whatever was declined mid-run is
    // never asked for again and the tile pulses forever.
    const deferredRef = React.useRef({
      payload: new Set<string>(),
      thumb: new Set<string>(),
    });
    const liveKeysRef = React.useRef(new Set<string>());
    const mountedRef = React.useRef(true);
    liveKeysRef.current = new Set(allItems.map((item) => item.versionId));
    const [resolvedVersion, setResolvedVersion] = React.useState(0);

    React.useEffect(() => {
      const live = new Set(allItems.map((item) => item.versionId));
      for (const [tag, controller] of captureRequests.current) {
        if (!live.has(tag.slice(tag.indexOf(":") + 1))) {
          controller.abort();
        }
      }
      let changed = false;
      for (const [key, entry] of payloadRef.current) {
        if (!live.has(key)) {
          entry.release?.();
          payloadRef.current.delete(key);
          changed = true;
        }
      }
      for (const [key, entry] of thumbRef.current) {
        if (!live.has(key)) {
          entry.release?.();
          thumbRef.current.delete(key);
          changed = true;
        }
      }
      if (changed) {
        setResolvedVersion((version) => version + 1);
      }
    }, [allItems]);

    React.useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        for (const controller of captureRequests.current.values()) {
          controller.abort();
        }
        for (const entry of payloadRef.current.values()) {
          entry.release?.();
        }
        for (const entry of thumbRef.current.values()) {
          entry.release?.();
        }
        payloadRef.current.clear();
        thumbRef.current.clear();
      };
    }, []);

    const requestKeys = React.useCallback(
      (keys: readonly string[], kind: "payload" | "thumb") => {
        const deferred = deferredRef.current[kind];
        for (const key of keys) {
          if (liveKeys.has(key)) {
            deferred.add(key);
            continue;
          }
          deferred.delete(key);
          const tag = `${kind}:${key}`;
          if (
            inFlightRef.current.has(tag) ||
            (kind === "payload" && payloadRef.current.has(key)) ||
            (kind === "thumb" && thumbRef.current.has(key))
          ) {
            continue;
          }
          const item = allItems.find((entry) => entry.versionId === key);
          if (!item) {
            continue;
          }
          const controller =
            !reader && item.capturePosition !== undefined
              ? new AbortController()
              : undefined;
          const work =
            kind === "payload"
              ? config.resolveCollectionItemPayload?.(item, controller?.signal)
              : config.resolveCollectionItemThumb?.(item, controller?.signal);
          if (!work) {
            continue;
          }
          if (controller) {
            captureRequests.current.set(tag, controller);
          }
          inFlightRef.current.add(tag);
          work
            .then((result) => {
              if (!(mountedRef.current && liveKeysRef.current.has(key))) {
                result.release?.();
                return;
              }
              if (kind === "payload" && "value" in result) {
                payloadRef.current.set(key, {
                  value: result.value,
                  release: result.release,
                  assetId: result.assetId,
                });
              }
              if (kind === "thumb") {
                thumbRef.current.set(key, {
                  thumbSrc: "thumbSrc" in result ? result.thumbSrc : undefined,
                  heading: "heading" in result ? result.heading : undefined,
                  release: result.release,
                });
              }
              setResolvedVersion((version) => version + 1);
            })
            .catch(() => {
              if (!(mountedRef.current && liveKeysRef.current.has(key))) {
                return;
              }
              if (kind === "payload") {
                payloadRef.current.set(key, { value: undefined });
              } else {
                thumbRef.current.set(key, {});
              }
              setResolvedVersion((version) => version + 1);
            })
            .finally(() => {
              inFlightRef.current.delete(tag);
              captureRequests.current.delete(tag);
            });
        }
      },
      [allItems, config, liveKeys, reader]
    );

    // Re-asks for what was declined mid-run, once the run has committed.
    React.useEffect(() => {
      for (const kind of ["payload", "thumb"] as const) {
        const settled = [...deferredRef.current[kind]].filter(
          (key) => !liveKeys.has(key)
        );
        if (settled.length > 0) {
          requestKeys(settled, kind);
        }
      }
    }, [liveKeys, requestKeys]);

    const slides = React.useMemo(() => {
      if (mode !== "gallery") {
        return undefined;
      }
      return viewerCollectionSlides(
        allItems,
        payloadRef.current,
        thumbRef.current,
        liveKeys,
        !reader
      );
    }, [allItems, liveKeys, mode, reader, resolvedVersion]);
    const [currentKey, setCurrentKey] = React.useState<string | null>(null);
    const viewedKey = slides?.some(({ key }) => key === currentKey)
      ? currentKey
      : slides?.find(
          (slide) => slide.takePosition !== undefined && slide.isSelectedVersion
        )?.key;
    const missingPayloads = [...payloadRef.current]
      .filter(([, entry]) => entry.value === undefined)
      .map(([key]) => key);
    const missingThumbs = [...thumbRef.current]
      .filter(([, entry]) => entry.thumbSrc === undefined)
      .map(([key]) => key);
    const retryStill =
      !reader &&
      sourceHandle === CAPTURE_FRAME_OUT &&
      (mode === "gallery"
        ? missingPayloads.length > 0 || missingThumbs.length > 0
        : Boolean(
            collectionItems.some((item) => item.selected) &&
              settledResolution === resolution &&
              asyncPayload?.value === undefined
          ));
    function retryMissingCaptures() {
      if (mode === "cursor") {
        retryCaptureRead();
        return;
      }
      for (const key of missingPayloads) {
        payloadRef.current.delete(key);
      }
      for (const key of missingThumbs) {
        thumbRef.current.delete(key);
      }
      setResolvedVersion((version) => version + 1);
      requestKeys(missingPayloads, "payload");
      requestKeys(missingThumbs, "thumb");
    }
    const [selecting, setSelecting] = React.useState(false);
    // A choice writes the source's history through the canvas lease, so a
    // viewer rendered outside an editor offers none.
    const selectable =
      mode === "gallery" &&
      leaseStatus === "owner" &&
      config.selectCollectionItem !== undefined &&
      config.canSelectCollectionItem?.(sourceHandle) === true &&
      sourceNode !== null;

    async function selectVersion(key: string) {
      const select = config.selectCollectionItem;
      const item = allItems.find((entry) => entry.versionId === key);
      if (
        !(select && sourceNode && item && lease?.status.get() === "owner") ||
        item.takePosition !== undefined ||
        selecting ||
        liveKeys.has(key)
      ) {
        return;
      }
      setSelecting(true);
      try {
        await select(sourceNode, sourceHandle, item, lease.histories);
      } catch {
        // Selection failures are handled by the app's history implementation.
      } finally {
        setSelecting(false);
      }
    }

    const isWired = connections.length > 0;
    const wiredValue = sourceNode ? getSourceLabel(sourceNode) : "";
    // Something downstream takes the pass-through: only then can what the
    // gallery shows differ from what is passed on.
    const outWired = useStore((store) =>
      config.passThrough === undefined
        ? false
        : store.edges.some(
            (edge) =>
              edge.source === id &&
              edge.sourceHandle === config.passThrough?.outHandle
          )
    );
    const helpText =
      typeof data.helpText === "string" ? data.helpText : undefined;
    const passiveOutput =
      reader && config.passThrough
        ? {
            ...(socketForDatatype(datatype ?? "") ?? ANY_DATATYPE_SOCKET),
            handleId: config.passThrough.outHandle,
            isConnectable: false,
            socketState: socketStateForRow({
              isRunning: false,
              isWired: outWired,
            }),
          }
        : undefined;

    const renderViewer = (comparison?: ViewerNodeProps["comparison"]) => (
      <ViewerNode
        comparison={comparison}
        currentKey={viewedKey}
        datatype={datatype}
        headerActions={
          <>
            <AnimatePresence initial={false}>
              {retryStill && (
                <motion.span
                  key="retry-capture"
                  {...MOTION_PATTERNS.popover}
                  initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                >
                  <Node.Action
                    aria-label="Retry captured images"
                    onClick={retryMissingCaptures}
                    title="Retry captured images"
                  >
                    <RotateCw aria-hidden />
                  </Node.Action>
                </motion.span>
              )}
              {galleryEnabled ? (
                // One icon, not a labelled switch: the header has to fit the
                // minimum card width with room left for the name.
                <motion.span
                  key="gallery-action"
                  {...MOTION_PATTERNS.popover}
                  className="inline-flex"
                  initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                >
                  <Node.Action
                    aria-label="Gallery view"
                    aria-pressed={mode === "gallery"}
                    className="aria-pressed:bg-glass-inset-bg aria-pressed:text-foreground"
                    onClick={() => {
                      const nextMode =
                        mode === "gallery" ? "cursor" : "gallery";
                      if (reader) {
                        setReaderMode(nextMode);
                      } else if (
                        !config.allowReaderInspection ||
                        lease?.status.get() === "owner"
                      ) {
                        updateData({ mode: nextMode });
                      }
                    }}
                    title={
                      collectionItems.some(
                        (item) => item.takePosition !== undefined
                      )
                        ? mode === "gallery"
                          ? "Show selected take"
                          : "Show all takes"
                        : mode === "gallery"
                          ? "Show latest"
                          : "Show all versions"
                    }
                  >
                    <GalleryHorizontalEnd aria-hidden />
                  </Node.Action>
                </motion.span>
              ) : null}
            </AnimatePresence>
            {reader ? null : <NodeCloseButton />}
          </>
        }
        hint={helpText}
        holdCurrent={batchLive}
        lifted={dragging}
        naming={reader ? { kind: naming.kind, name: naming.name } : naming}
        onCurrentKeyChange={setCurrentKey}
        onMediaCardSize={reader ? undefined : fitCardToMedia}
        onRequestPayloads={(keys) => requestKeys(keys, "payload")}
        onRequestThumbs={
          reader ? undefined : (keys) => requestKeys(keys, "thumb")
        }
        onSelectVersion={selectable ? selectVersion : undefined}
        onSizeChange={reader ? undefined : stopFittingCard}
        passesSelected={outWired}
        pending={pending}
        renderStreamingSlide={(runId) =>
          first ? (
            <StreamedText
              datatype={datatype ?? "markdown"}
              nodeId={first.source}
              runId={runId}
            />
          ) : null
        }
        resizable={!reader}
        selectingVersion={selecting}
        slides={slides}
        state={getViewerNodeState(connections.length, payload)}
        streamSlot={
          !reader && first && runSlots.length === 1 && runSlots[0] ? (
            <StreamedText
              datatype={datatype ?? "markdown"}
              nodeId={first.source}
              runId={runSlots[0].runId}
            />
          ) : undefined
        }
        title={naming.kind}
        value={mode === "gallery" || liveRun ? undefined : payload}
      >
        <Node.Section>
          {config.passThrough && !reader ? (
            <ViewerPassThroughRow
              completions={completions}
              data={data}
              datatypeOf={datatypeOf}
              id={id}
              isWired={isWired}
              outWired={outWired}
              passThrough={config.passThrough}
              runs={runs}
              source={sourceNode}
              sourceHandle={sourceHandle}
              viewerDataHandle={config.viewerDataHandle}
              wiredValue={wiredValue}
            />
          ) : (
            <Node.Row
              binding="wired"
              handleId={config.viewerDataHandle}
              isConnectable={reader ? false : undefined}
              label="Input"
              passThrough={passiveOutput}
              required
              shape="hexagon"
              socketState={socketStateForRow({ isRunning: false, isWired })}
              subtype="polymorphic"
              wiredValue={wiredValue}
            />
          )}
        </Node.Section>
      </ViewerNode>
    );
    const displayedSlide =
      slides?.find((slide) => slide.key === viewedKey) ?? slides?.[0];
    return !reader &&
      config.resolveComparisonOrigin &&
      first &&
      sourceHandle ? (
      <ViewerComparisonHost
        assetId={
          mode === "gallery"
            ? payloadRef.current.get(displayedSlide?.key ?? "")?.assetId
            : payloadSettled
              ? asyncPayload?.assetId
              : undefined
        }
        pending={
          mode === "gallery"
            ? displayedSlide?.status === "pending" ||
              displayedSlide?.status === "streaming"
            : !payloadSettled || mediaPending || liveRun
        }
        resolveOrigin={config.resolveComparisonOrigin}
        sourceHandle={sourceHandle}
        sourceId={first.source}
        value={
          mode === "gallery"
            ? displayedSlide?.value
            : liveRun || mediaPending || !payloadSettled
              ? undefined
              : payload
        }
        versionId={mode === "gallery" ? displayedSlide?.key : undefined}
      >
        {renderViewer}
      </ViewerComparisonHost>
    ) : (
      renderViewer()
    );
  }

  return BoundViewerNode;
}
