import { useStore as useNanoStore } from "@nanostores/react";
import type { HostId } from "@splayflo/models";
import {
  $groupWireDragActive,
  type DriftSpec,
  EdgeRoutePublisher,
  finishSocketZone,
  GroupWirePreview,
  getEdgeStyle,
  type IsValidGravityTarget,
  KeyboardSocketContext,
  SocketZones,
  type StarFieldLayer,
  useGravity,
} from "@splayflo/uikit";
import {
  Background,
  BackgroundVariant,
  type ColorMode,
  type Connection,
  type DefaultEdgeOptions,
  type Edge,
  EdgeLabelRenderer,
  type FinalConnectionState,
  type InternalNode,
  type IsValidConnection,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  useStoreApi,
  type Viewport,
  type XYPosition,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import "@xyflow/react/dist/style.css";
import { CanvasDocHandleProvider } from "@/canvasDoc/CanvasDocHandleContext";
import { CanvasDocProvider } from "@/canvasDoc/CanvasDocProvider";
import { clearStaleDragFlags } from "@/canvasDoc/clearStaleDragFlags";
import { createCanvasDocHandle } from "@/canvasDoc/createCanvasDocHandle";
import { createFieldClassifier } from "@/canvasDoc/createFieldClassifier";
import { retireCanvasNodes } from "@/canvasDoc/retireCanvasNodes";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import {
  CanvasHistoryProvider,
  useCanvasHistory,
} from "@/canvasHistory/CanvasHistoryContext";
import { createObjectsOf } from "@/canvasHistory/createObjectsOf";
import { createUndoableKeysOf } from "@/canvasHistory/createUndoableKeysOf";
import { ALL_SCOPE, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { useFlowClipboard } from "@/clipboard/useFlowClipboard/useFlowClipboard";
import type { CanvasSwitcherNotify } from "@/editor/components/CanvasSwitcher/CanvasSwitcher";
import {
  type NodePickerItem,
  pickerItemFromDefinition,
} from "@/editor/components/NodePicker/pickerItemFromDefinition";
import { SelectionGroupOverlay } from "@/editor/components/SelectionGroupOverlay/SelectionGroupOverlay";
import { LEGACY_HYDRATE_FAILED_MESSAGE } from "@/editor/constants";
import type { FlowLeavePreparation } from "@/editor/createLeavePreparation";
import { FlowCanvasProvider } from "@/editor/FlowCanvasContext";
import { FlowInteractionContext } from "@/editor/FlowInteractionContext";
import {
  type CanvasWriterStatus,
  FlowPersistenceProvider,
  useFlowPersistence,
  useStrictNodeDataWrite,
} from "@/editor/FlowPersistenceContext";
import { GroupWireDropContext } from "@/editor/GroupWireDropContext";
import {
  hydrateLegacyLlmCanvas,
  type LegacyHydrateResult,
} from "@/editor/hydrateLegacyLlmCanvas/hydrateLegacyLlmCanvas";
import {
  MediaImportProvider,
  useImportMedia,
} from "@/editor/MediaImportContext";
import { useLeaseWriterStatus } from "@/editor/useLeaseWriterStatus/useLeaseWriterStatus";
import { GROUP_KIND } from "@/nodes/group/constants";
import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";
import { modelCreationIssue } from "@/nodes/llm/modelCreationIssue";
import { FlowRegistryProvider } from "@/registry/FlowRegistryContext";
import type { FlowRegistry } from "@/registry/types";
import {
  CanvasLeaseProvider,
  useCanvasLease,
} from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { useLeaseStatus } from "@/storage/useLeaseStatus";
import { clearFlowChatHistory } from "@/stores/flowChatHistories";
import {
  abortAllFlowChatStreams,
  abortFlowChatStream,
} from "@/stores/flowChatStreams";
import { $flowClosedCanvases } from "@/stores/flowClosedCanvases";
import { clearFlowLlmHistory } from "@/stores/flowLlmHistories";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import { requestNodeAutoFocus } from "@/stores/flowNodeAutoFocus";
import { clearFlowTextEditorHistory } from "@/stores/flowTextEditorHistories";
import { modelCatalogModels } from "@/stores/modelCatalog";
import { appendFlowEdge } from "@/utils/appendFlowEdge";
import { buildGroupMembers } from "@/utils/buildGroupMembers/buildGroupMembers";
import { cn } from "@/utils/cn";
import { createFlowNode } from "@/utils/createFlowNode";
import {
  type CompatibleTarget,
  type DragOrigin,
  findCompatibleNodeTargets,
} from "@/utils/findCompatibleNodeTargets";
import { getNodeKind } from "@/utils/getNodeKind";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isRecord } from "@/utils/isRecord";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";
import { markFrameDropTarget } from "@/utils/markFrameDropTarget/markFrameDropTarget";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { planDragWires } from "@/utils/planDragWires/planDragWires";
import { planGroupNodeConnections } from "@/utils/planGroupNodeConnections/planGroupNodeConnections";
import { prepareConnectionGraph } from "@/utils/prepareConnectionGraph";
import { resolveMembershipOnDrop } from "@/utils/resolveMembershipOnDrop/resolveMembershipOnDrop";
import { useFlowEdgeStates } from "@/utils/useFlowEdgeStates/useFlowEdgeStates";
import { NodePicker } from "../NodePicker";
import { CascadeBlockNotice } from "./CascadeBlockNotice/CascadeBlockNotice";
import { ChatPromptEdges } from "./ChatPromptEdges";
import { chatPromptRouteRequests } from "./chatPromptRouteRequests";
import {
  FIT_VIEW_OPTIONS,
  TAKEDOWN_DELETE_LABEL,
  TAKEDOWN_PROGRESS_ID_PREFIX,
} from "./constants";
import { DriftBackground } from "./DriftBackground";
import { deleteCanvasSelection } from "./deleteCanvasSelection/deleteCanvasSelection";
import { directoryRejections } from "./directoryRejections/directoryRejections";
import { edgeTypes } from "./edgeTypes";
import { FlowAutosaveWatcher } from "./FlowAutosaveWatcher/FlowAutosaveWatcher";
import { FlowConnectionLine } from "./FlowConnectionLine";
import { FlowControls } from "./FlowControls";
import { GRAVITY_PARAMS } from "./gravityParams";
import { groupSelectionFor } from "./groupSelectionFor";
import { isGravityTargetValid } from "./isGravityTargetValid";
import { joinsCaughtSocket } from "./joinsCaughtSocket";
import { MarqueeRect } from "./MarqueeRect";
import { mediaDropTarget } from "./mediaDropTarget/mediaDropTarget";
import { migrateTargetHandleAliases } from "./migrateTargetHandleAliases";
import { NodePanelLayer } from "./NodePanelLayer";
import { planCanvasDelete } from "./planCanvasDelete/planCanvasDelete";
import { reconcileNodeSizes } from "./reconcileNodeSizes/reconcileNodeSizes";
import { SliceLine } from "./SliceLine";
import { StarBackground } from "./StarBackground";
import { sourceSocket } from "./sourceSocket";
import { useAbortRemovedChatStreams } from "./useAbortRemovedChatStreams/useAbortRemovedChatStreams";
import { useAutoNodeNames } from "./useAutoNodeNames/useAutoNodeNames";
import { useCanvasHistoryKeys } from "./useCanvasHistoryKeys/useCanvasHistoryKeys";
import { useCanvasSelectAllKeys } from "./useCanvasSelectAllKeys/useCanvasSelectAllKeys";
import { useDeleteStep } from "./useDeleteStep/useDeleteStep";
import { useEdgeSlice } from "./useEdgeSlice/useEdgeSlice";
import { useEditorLease } from "./useEditorLease/useEditorLease";
import {
  type FlowEditorControls,
  useFlowEditorControls,
} from "./useFlowEditorControls";
import type {
  FlowPresentation,
  FlowSandbox,
} from "./useFlowGestureController/types";
import { useFlowGestureController } from "./useFlowGestureController/useFlowGestureController";
import { useHandleBoundsSync } from "./useHandleBoundsSync/useHandleBoundsSync";
import { useLeavePreparationBoundary } from "./useLeavePreparationBoundary";
import { useMediaImport } from "./useMediaImport/useMediaImport";
import { usePaneDoubleTap } from "./usePaneDoubleTap/usePaneDoubleTap";
import { useTouchLongPress } from "./useTouchLongPress/useTouchLongPress";
import { useTouchMarquee } from "./useTouchMarquee/useTouchMarquee";
import { WireBands } from "./WireBands/WireBands";

const DEFAULT_EDGE_OPTIONS: DefaultEdgeOptions = { type: "flow" };
const PRO_OPTIONS = { hideAttribution: true };

type PickerState = {
  screen: { x: number; y: number };
  client: { x: number; y: number };
  items: NodePickerItem[];
  pendingWire:
    | {
        targets: CompatibleTarget[];
        fromNodeId: string;
        fromSource: boolean;
      }
    | { memberIds: readonly string[]; newNodeId: string }
    | null;
};

export type FlowEditorProps = {
  /** Read-only visitor UI, with a separate, bounded script control port. */
  presentation?: FlowPresentation;
  /** Local scene. Editing works through the native editor, creation does not. */
  sandbox?: FlowSandbox;
  canvasId: string;
  /**
   * The fingerprint of the stored snapshot this editor mounted with
   * (`LoadedCanvas.fingerprint`), or `ABSENT_FINGERPRINT` for a canvas with
   * no stored snapshot. Read once, when the editor takes its lease.
   */
  fingerprint: string;
  /**
   * Called once per lease when it goes stale: the lock reached this tab after
   * it opened as a reader, so its copy may be old. The route reloads the
   * canvas and remounts the editor.
   */
  onStale?: () => void | Promise<void>;
  /** The hydrated graph has rendered with a usable writer or reader lease. */
  onCanvasReady?: () => void;
  /** Exposes canvas-local selection and camera controls to app chrome. */
  onEditorControls?: (controls: FlowEditorControls | null) => void;
  /** Receives live graph motion after initial sync catch-up has settled. */
  liveRemoteMotionReady?: boolean;
  /** The mounted canvas's local save boundary, cleared when the editor closes. */
  onLeavePreparation?: (preparation: FlowLeavePreparation | null) => void;
  catalogReady: boolean;
  /** Render saved model references and settings without normalizing them. */
  localOnly?: boolean;
  /** Experimental stationary socket membranes; gravity remains the default. */
  socketZones?: boolean;
  catalogDefaultHost?: HostId;
  initialNodes: Node[];
  initialEdges: Edge[];
  initialViewport: Viewport | null;
  registry: FlowRegistry<Record<string, unknown>>;
  theme: ColorMode;
  onResetEphemera?: () => void;
  /** Canvas grid: undefined = default dots, null = none, object = 26/130 line grid. */
  gridColors?: { minor: string; major: string } | null;
  /** Star texture that rides the viewport, in place of the grid. */
  starField?: readonly StarFieldLayer[] | null;
  /** Drift's mist and flecks, drawn on one canvas that pans and zooms behind the graph. */
  driftField?: DriftSpec | null;
  /** Called when files are dropped on the canvas pane. Position is in flow coordinates. */
  onCanvasFileDrop?: (
    files: FileList,
    position: XYPosition,
    addNode: (kind: string, position: XYPosition) => string | null
  ) => void;
  /**
   * Surfaces a refusal, or a question with one action (a delete that takes
   * something down), without adding a toast dependency to flow.
   */
  notify?: CanvasSwitcherNotify;
  /**
   * Called when another device's restore of this canvas reached it and the
   * canvas's undo started over (versions spec §7); `restoredAt` is the
   * restore's time.
   */
  onRestored?: (restoredAt: number) => void;
  /**
   * Where an open node's panel renders (`FlowNodeSpec.panel`): an element
   * the app places beside the canvas. Absent or null, no panel renders.
   */
  panelHost?: HTMLElement | null;
};

export function FlowEditor(props: FlowEditorProps) {
  const closed = useNanoStore($flowClosedCanvases).has(props.canvasId);
  // A canvas being deleted from this tab shows nothing: the editor below
  // unmounts, saving its last edit, and releases its lease (CanvasSwitcher).
  return closed ? null : <LeasedFlowEditor {...props} />;
}

function LeasedFlowEditor(props: FlowEditorProps) {
  const lease = useEditorLease({
    canvasId: props.canvasId,
    fingerprint: props.fingerprint,
    onStale: props.onStale,
    notify: props.notify,
  });
  // Nothing renders before the lease exists: every save below goes through it.
  if (lease === null) {
    return null;
  }
  return (
    <CanvasLeaseProvider lease={lease}>
      <FlowInteractionContext.Provider
        value={
          props.presentation
            ? "presentation"
            : props.sandbox
              ? "sandbox"
              : "edit"
        }
      >
        <ReactFlowProvider>
          <FlowRegistryProvider registry={props.registry}>
            <FlowCanvasProvider canvasId={props.canvasId}>
              <KeyboardSocketContext.Provider
                value={
                  props.sandbox !== undefined &&
                  props.presentation === undefined
                }
              >
                <FlowEditorBody {...props} />
              </KeyboardSocketContext.Provider>
            </FlowCanvasProvider>
          </FlowRegistryProvider>
        </ReactFlowProvider>
      </FlowInteractionContext.Provider>
    </CanvasLeaseProvider>
  );
}

/**
 * Calling `useMediaImport` (and therefore `useQueryClient`) is only safe when
 * a registry actually declares `mediaImportKind` — a hook cannot be called
 * conditionally, but this component can be *mounted* conditionally, which is
 * why `FlowEditorBody` only renders it for registries that opt in.
 */
function MediaImportLayer({
  canvasId,
  writerStatus,
  mediaImportKind,
  textImportKind,
  modelImportKind,
  notify,
  children,
}: {
  canvasId: string;
  writerStatus: CanvasWriterStatus;
  mediaImportKind: string;
  textImportKind: string | undefined;
  modelImportKind: string | undefined;
  notify?: (message: string) => void;
  children: React.ReactNode;
}) {
  const history = useCanvasHistory();
  const lease = useCanvasLease();
  const importMedia = useMediaImport({
    canvasId,
    writerStatus,
    histories: lease.histories,
    mediaImportKind,
    textImportKind,
    modelImportKind,
    notify,
    record: history.record,
  });
  return (
    <MediaImportProvider importMedia={importMedia}>
      {children}
    </MediaImportProvider>
  );
}

function FlowEditorBody({
  presentation,
  sandbox,
  socketZones,
  canvasId,
  fingerprint,
  catalogReady,
  catalogDefaultHost,
  localOnly,
  initialNodes,
  initialEdges,
  initialViewport,
  registry,
  theme,
  gridColors,
  starField,
  driftField,
  onResetEphemera,
  onCanvasFileDrop,
  notify,
  onRestored,
  panelHost,
  onCanvasReady,
  onEditorControls,
  liveRemoteMotionReady,
  onLeavePreparation,
}: FlowEditorProps) {
  const writerStatus = useLeaseWriterStatus();
  const { canvases, idle } = useFlowStorage();

  const reactFlow = useReactFlow<Node, Edge>();
  const undoableKeysOf = React.useMemo(
    () => createUndoableKeysOf(registry),
    [registry]
  );
  // `notify` is read through a ref, never listed in the memo's deps: the
  // recorder must outlive renders (its undo/redo stacks live only in this
  // closure), so a caller passing a non-memoized `notify` must not rebuild
  // it and silently discard the stacks.
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  const onRestoredRef = React.useRef(onRestored);
  onRestoredRef.current = onRestored;
  const undoableKeysOfRef = React.useRef(undoableKeysOf);
  undoableKeysOfRef.current = undoableKeysOf;
  const objectsOf = React.useMemo(() => createObjectsOf(registry), [registry]);
  const objectsOfRef = React.useRef(objectsOf);
  objectsOfRef.current = objectsOf;
  // `useReactFlow()`'s functions keep one identity for the provider's life;
  // the object around them does not (`index.mjs:1035-1215`).
  const [handle] = React.useState(() => {
    const guard = canvases.guardHistoryStep;
    return createCanvasDocHandle({
      getNodes: reactFlow.getNodes,
      setNodes: reactFlow.setNodes,
      setEdges: reactFlow.setEdges,
      undoableKeysOf: (node) => undoableKeysOfRef.current(node),
      flush: (run) => flushSync(run),
      requestFrame: (run) => {
        const frame = requestAnimationFrame(run);
        return () => cancelAnimationFrame(frame);
      },
      scheduleRestoreRelease: (run) => {
        requestAnimationFrame(run);
      },
      hasVideoLedger: (node) => hasMediaLedgerEntries(node.data),
      guardStructuralStep:
        guard === undefined ? undefined : (step) => guard(canvasId, step),
      notify: (message) => notifyRef.current?.(message),
      onRestored: (restoredAt) => onRestoredRef.current?.(restoredAt),
      objectsOf: (node) => objectsOfRef.current(node),
    });
  });
  const history = handle.history;
  React.useEffect(() => {
    history.setEnabled(writerStatus === "owner");
  }, [history, writerStatus]);

  const saveStatus = canvases.saveStatus(canvasId);

  const body = (
    <FlowEditorInner
      canvasId={canvasId}
      catalogDefaultHost={catalogDefaultHost}
      catalogReady={catalogReady}
      driftField={driftField}
      fingerprint={fingerprint}
      gridColors={gridColors}
      initialEdges={initialEdges}
      initialNodes={initialNodes}
      initialViewport={initialViewport}
      liveRemoteMotionReady={liveRemoteMotionReady}
      localOnly={localOnly}
      notify={notify}
      onCanvasFileDrop={onCanvasFileDrop}
      onCanvasReady={onCanvasReady}
      onEditorControls={onEditorControls}
      onLeavePreparation={onLeavePreparation}
      onResetEphemera={onResetEphemera}
      panelHost={panelHost}
      presentation={presentation}
      registry={registry}
      sandbox={sandbox}
      socketZones={socketZones}
      starField={starField}
      theme={theme}
      writerStatus={presentation ? "reader" : writerStatus}
    />
  );

  return (
    <CanvasDocHandleProvider handle={handle}>
      <CanvasHistoryProvider history={history}>
        <FlowPersistenceProvider
          leaveStorageIdle={onLeavePreparation === undefined ? undefined : idle}
          notify={notify}
          saveStatus={saveStatus}
        >
          {sandbox || registry.mediaImportKind === undefined ? (
            body
          ) : (
            // Mount the layer only for registries that support media imports.
            // Otherwise useMediaImport's useQueryClient call would require
            // every application to provide a query client for this layer.
            <MediaImportLayer
              canvasId={canvasId}
              mediaImportKind={registry.mediaImportKind}
              modelImportKind={registry.modelImportKind}
              notify={notify}
              textImportKind={registry.textImportKind}
              writerStatus={presentation ? "reader" : writerStatus}
            >
              {body}
            </MediaImportLayer>
          )}
        </FlowPersistenceProvider>
      </CanvasHistoryProvider>
    </CanvasDocHandleProvider>
  );
}

function FlowEditorInner({
  presentation,
  sandbox,
  socketZones,
  canvasId,
  catalogReady,
  catalogDefaultHost,
  localOnly,
  initialNodes,
  initialEdges,
  initialViewport,
  registry,
  theme,
  gridColors,
  starField,
  driftField,
  onResetEphemera,
  onCanvasFileDrop,
  onCanvasReady,
  onEditorControls,
  liveRemoteMotionReady,
  onLeavePreparation,
  notify,
  panelHost,
  writerStatus,
}: FlowEditorProps & { writerStatus: CanvasWriterStatus }) {
  const storage = useFlowStorage();
  const reactFlow = useReactFlow<Node, Edge>();
  const allowNodeCreation = !sandbox && writerStatus === "owner";
  const fixedCamera = sandbox
    ? sandbox.camera === "fixed"
    : Boolean(presentation);
  const promptRouteRequests = React.useCallback(
    (nodes: ReadonlyMap<string, InternalNode>) =>
      registry.textImportKind === undefined
        ? []
        : chatPromptRouteRequests(nodes, registry.textImportKind),
    [registry.textImportKind]
  );
  const history = useCanvasHistory();
  const canvasDoc = useCanvasDoc();
  useFlowEditorControls(onEditorControls);
  const classifier = React.useMemo(
    () => createFieldClassifier(registry),
    [registry]
  );
  useAutoNodeNames(writerStatus);
  useCanvasHistoryKeys(writerStatus);
  useCanvasSelectAllKeys(reactFlow, writerStatus);
  useFlowEdgeStates();
  // A group drag previews one wire per member; each takes the hue its edge
  // will have once released.
  const groupPreviewSocket = React.useCallback(
    (nodeId: string, handleId: string) =>
      sourceSocket(registry, handleId, reactFlow.getNode(nodeId)?.data),
    [registry, reactFlow]
  );
  const { leavePreparation, scheduleAutosave, saveSnapshot } =
    useFlowPersistence();
  const strictWrite = useStrictNodeDataWrite();
  const onMoveEnd = scheduleAutosave;
  // A chat reply still streaming when the editor goes is lost: the request
  // is aborted and nothing is stored, so its message reads "No reply".
  React.useEffect(() => () => abortAllFlowChatStreams(), []);
  useAbortRemovedChatStreams();
  const lease = useCanvasLease();
  const leaseStatus = useLeaseStatus();
  const leaseSettled = leaseStatus !== "opening";
  const storeApi = useStoreApi();
  const [migratedGraph, setMigratedGraph] =
    React.useState<LegacyHydrateResult | null>(null);
  const viewportReady = useStore(
    (state) =>
      (onCanvasReady !== undefined || onLeavePreparation !== undefined) &&
      state.panZoom !== null
  );
  React.useLayoutEffect(() => {
    if (
      viewportReady &&
      migratedGraph !== null &&
      (leaseStatus === "owner" || leaseStatus === "reader")
    ) {
      onCanvasReady?.();
    }
  }, [leaseStatus, migratedGraph, onCanvasReady, viewportReady]);
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  const initialNodesRef = React.useRef(initialNodes);
  initialNodesRef.current = initialNodes;
  const initialEdgesRef = React.useRef(initialEdges);
  initialEdgesRef.current = initialEdges;
  const catalogDefaultHostRef = React.useRef(catalogDefaultHost);
  catalogDefaultHostRef.current = catalogDefaultHost;

  const initialGraph = React.useCallback(
    () =>
      retireCanvasNodes(
        { nodes: initialNodesRef.current, edges: initialEdgesRef.current },
        registry.retiredNodeKinds
      ),
    [registry.retiredNodeKinds]
  );
  const runLegacyHydrate = React.useCallback(
    () =>
      hydrateLegacyLlmCanvas({
        ...initialGraph(),
        models: modelCatalogModels(),
        defaultHost: catalogDefaultHostRef.current,
        isValidConnection: registry.isValidConnection,
        histories: lease.histories,
        preserveSavedData: localOnly,
      }),
    [initialGraph, lease, localOnly, registry]
  );

  // The hydrate starts once the lease has left `opening`, so it runs once,
  // with the status it keeps: an owner writes the migration, a reader keeps
  // it in memory. Nothing under React Flow mounts before it, so the nodes'
  // history hooks and media batches start after the lease settled too. It is
  // this mount's own: StrictMode's second effect run reuses it through the
  // ref, and no other mount ever does, since another mount holds another
  // lease. Once set, the graph is never cleared: React Flow must not unmount
  // while the persistence provider stays mounted.
  const hydrateRef = React.useRef<Promise<LegacyHydrateResult> | null>(null);
  // A failed hydrate is said once per mount: the promise is kept, and an
  // effect that runs again attaches a new handler to it.
  const hydrateFailureShownRef = React.useRef(false);
  React.useEffect(() => {
    if (!(catalogReady && leaseSettled)) {
      return;
    }
    let cancelled = false;
    hydrateRef.current ??= runLegacyHydrate();
    // biome-ignore lint/complexity/noVoid: fire-and-forget hydrate; StrictMode's second run awaits the same promise
    void hydrateRef.current.then(
      (result) => {
        if (!cancelled) {
          setMigratedGraph(result);
        }
      },
      (cause: unknown) => {
        if (cancelled || hydrateFailureShownRef.current) {
          return;
        }
        hydrateFailureShownRef.current = true;
        // A history read failed, so the legacy nodes cannot be classified.
        // The canvas shows as stored; nothing migrated is saved, and the
        // next open tries again.
        console.warn(
          "flow: the canvas's older nodes could not be updated",
          cause
        );
        notifyRef.current?.(LEGACY_HYDRATE_FAILED_MESSAGE);
        setMigratedGraph({
          ...initialGraph(),
          changed: false,
        });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [catalogReady, initialGraph, leaseSettled, runLegacyHydrate]);

  const mountedAtRef = React.useRef(Date.now());
  const cleanedRef = React.useRef(false);
  React.useEffect(() => {
    if (
      writerStatus !== "owner" ||
      migratedGraph === null ||
      cleanedRef.current
    ) {
      return;
    }
    cleanedRef.current = true;
    const liveNodeIds = new Set(migratedGraph.nodes.map((node) => node.id));
    const before = mountedAtRef.current;
    // biome-ignore lint/complexity/noVoid: fire-and-forget cleanup; every history kind, one lease call
    void lease.histories
      .removeOrphans(liveNodeIds, before)
      .catch(() => undefined);
  }, [lease, migratedGraph, writerStatus]);

  const hydratedInitialNodes = React.useMemo(
    () =>
      migratedGraph === null
        ? []
        : reconcileNodeSizes(
            orderParentsFirst(clearStaleDragFlags(migratedGraph.nodes)),
            registry
          ),
    [migratedGraph, registry]
  );

  // Shared by Cmd+G and the temporary group's Group button.
  const groupSelection = React.useMemo(
    () => groupSelectionFor(reactFlow, notify),
    [notify, reactFlow]
  );

  React.useEffect(() => {
    if (!allowNodeCreation) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "g" || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (isTypingTarget(event.target) || isOverlayTarget(event.target)) {
        return;
      }
      event.preventDefault();
      groupSelection();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [allowNodeCreation, groupSelection]);

  const { open: openDeleteStep, close: closeDeleteStep } = useDeleteStep(
    history.record
  );

  const deleteSelection = React.useCallback(() => {
    deleteCanvasSelection(reactFlow, false, history.record);
  }, [history, reactFlow]);

  React.useEffect(() => {
    if (writerStatus !== "owner") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Backspace" && event.key !== "Delete") {
        return;
      }
      if (isTypingTarget(event.target) || isOverlayTarget(event.target)) {
        return;
      }
      if (deleteCanvasSelection(reactFlow, event.shiftKey, history.record)) {
        event.preventDefault();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [history, reactFlow, writerStatus]);

  // The waiting autosave is made by the persistence provider's layout
  // cleanup, which runs before this one (D1).
  React.useEffect(
    () => () => {
      onResetEphemera?.();
    },
    [onResetEphemera]
  );

  const migratedInitialEdges = React.useMemo(
    () =>
      migrateTargetHandleAliases(
        migratedGraph === null ? [] : migratedGraph.nodes,
        migratedGraph === null ? [] : migratedGraph.edges,
        registry
      ),
    [migratedGraph, registry]
  );

  // Both migrations, the legacy hydrate's and the edge aliases', are saved
  // once, through the provider, so a failure shows like an autosave's (D9).
  // Only an owner saves; a reader keeps them in memory. The ref keeps it to
  // one save per mount.
  const migrationSavedRef = React.useRef(false);
  React.useEffect(() => {
    if (
      migratedGraph === null ||
      writerStatus !== "owner" ||
      migrationSavedRef.current ||
      !(migratedGraph.changed || migratedInitialEdges.changed)
    ) {
      return;
    }
    migrationSavedRef.current = true;
    saveSnapshot({
      nodes: hydratedInitialNodes,
      edges: migratedInitialEdges.edges,
      viewport: initialViewport,
    }).catch(() => undefined);
  }, [
    hydratedInitialNodes,
    initialViewport,
    migratedGraph,
    migratedInitialEdges,
    saveSnapshot,
    writerStatus,
  ]);

  const presenting = presentation !== undefined;
  const onController = presentation?.onController ?? sandbox?.onController;
  const canPresent = React.useCallback(
    () => onController !== undefined && lease.status.get() === "owner",
    [lease, onController]
  );
  const canPresentConnection = React.useCallback(
    (connection: Connection) => {
      if (!(canPresent() && presentation)) {
        return false;
      }
      const matches = (entry: Edge | Connection) =>
        entry.source === connection.source &&
        entry.sourceHandle === connection.sourceHandle &&
        entry.target === connection.target &&
        entry.targetHandle === connection.targetHandle;
      if (!presentation.connections.some(matches)) {
        return false;
      }
      const { edges, nodeLookup } = storeApi.getState();
      const source = nodeLookup.get(connection.source);
      const target = nodeLookup.get(connection.target);
      const input = connection.targetHandle;
      if (
        !(
          source &&
          target &&
          input &&
          source.internals.handleBounds?.source?.some(
            (handle) => handle.id === connection.sourceHandle
          ) &&
          target.internals.handleBounds?.target?.some(
            (handle) => handle.id === input
          )
        )
      ) {
        return false;
      }
      return (
        !edges.some(
          (edge) =>
            matches(edge) ||
            (registry.singleInputHandles.has(input) &&
              edge.target === target.id &&
              edge.targetHandle === input)
        ) &&
        registry.isValidConnection(
          source.type,
          connection.sourceHandle,
          target.type,
          input,
          {
            sourceData: source.data,
          }
        )
      );
    },
    [canPresent, presentation, registry, storeApi]
  );

  // Gravity may only drift nodes toward handles that would form a valid
  // connection — otherwise an output attracts invalid inputs (and vice
  // versa). Reuse the registry's connection-validity authority.
  const isValidGravityTarget = React.useCallback<IsValidGravityTarget>(
    (from, target) => {
      if (presentation) {
        return (
          from.isSource &&
          canPresentConnection({
            source: from.nodeId,
            sourceHandle: from.handleId,
            target: target.nodeId,
            targetHandle: target.handleId,
          })
        );
      }
      const fromNode = reactFlow.getNode(from.nodeId);
      const targetNode = reactFlow.getNode(target.nodeId);
      if (
        socketZones &&
        reactFlow
          .getEdges()
          .some(
            (edge) =>
              edge.source === (from.isSource ? from.nodeId : target.nodeId) &&
              edge.sourceHandle ===
                (from.isSource ? from.handleId : target.handleId) &&
              edge.target === (from.isSource ? target.nodeId : from.nodeId) &&
              edge.targetHandle ===
                (from.isSource ? target.handleId : from.handleId)
          )
      ) {
        return false;
      }
      return isGravityTargetValid(
        from,
        {
          kind: getNodeKind(fromNode),
          data: isRecord(fromNode?.data) ? fromNode.data : undefined,
        },
        target,
        {
          kind: getNodeKind(targetNode),
          data: isRecord(targetNode?.data) ? targetNode.data : undefined,
        },
        registry.isValidConnection
      );
    },
    [presentation, canPresentConnection, reactFlow, registry, socketZones]
  );

  const canceledConnection = React.useRef(false);
  const gravityHeld = React.useRef<ReadonlySet<string> | null>(null);
  const { candidateRef, candidateAt, restPositionOf, sampleCandidate } =
    useGravity<Node>({
      zones: socketZones,
      presentation: presenting,
      canceled: canceledConnection,
      params: GRAVITY_PARAMS,
      setNodes: reactFlow.setNodes,
      isValidTarget: isValidGravityTarget,
      restoredIds: () => history.restoredIds(),
      onHeldChange: (ids) => {
        gravityHeld.current = ids;
        canvasDoc.setHeld(ids);
      },
    });

  // null when no ancestor <MediaImportLayer> is mounted — i.e. the registry
  // declares no mediaImportKind. That is a legitimate configuration, not an
  // error: the canvas simply imports nothing on drop.
  const importMedia = useImportMedia();

  const containerRef = React.useRef<HTMLDivElement>(null);
  useLeavePreparationBoundary(
    onLeavePreparation,
    viewportReady && migratedGraph !== null,
    containerRef,
    panelHost
  );
  useFlowClipboard({
    allowPaste: !sandbox,
    containerRef,
    importMedia,
    notify,
    writerStatus,
  });
  // The scissors button: while it is on, a drag on empty canvas or on a wire
  // cuts wires with any pointer. Escape turns it off. A tab that only reads
  // the canvas has no scissors.
  const [scissorsOn, setScissorsOn] = React.useState(false);
  const [bandsOn, setBandsOn] = React.useState(false);
  const bands = bandsOn && writerStatus === "owner";
  const toggleBands = React.useCallback(() => {
    setBandsOn((on) => !on);
    setScissorsOn(false);
  }, []);
  const exitBands = React.useCallback(() => setBandsOn(false), []);
  const scissors = scissorsOn && writerStatus === "owner";
  const toggleScissors = React.useCallback(() => {
    setScissorsOn((on) => !on);
    setBandsOn(false);
  }, []);
  React.useEffect(() => {
    if (!scissors) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // An Escape inside a node's panel or another overlay closes that.
      if (event.key === "Escape" && !isOverlayTarget(event.target)) {
        setScissorsOn(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [scissors]);
  const { slice } = useEdgeSlice(
    containerRef,
    writerStatus === "owner" && !bands,
    scissors
  );

  React.useEffect(() => {
    const onFocusOut = () => {
      history.breakCoalescing();
    };
    document.addEventListener("focusout", onFocusOut);
    return () => document.removeEventListener("focusout", onFocusOut);
  }, [history]);

  const { marquee, startMarquee } = useTouchMarquee(containerRef);
  // A finger has no Shift: touch-and-hold on the pane draws a marquee. While
  // the scissors are on, a finger cuts instead.
  useTouchLongPress(
    containerRef,
    writerStatus === "owner" && !scissors && !bands,
    startMarquee
  );
  // Healing runs everywhere; the console warning is dev-only. Vite statically
  // replaces `import.meta.env.DEV` with a boolean literal, and Boolean() only
  // satisfies the ambient env typing, which declares the value as a string.
  const measureHandles = useHandleBoundsSync(Boolean(import.meta.env.DEV));
  const [picker, setPicker] = React.useState<PickerState | null>(null);

  const onConnect = React.useCallback(
    (params: Connection) => {
      if (canceledConnection.current || writerStatus !== "owner") {
        return;
      }
      finishSocketZone(true, params);
      const before = {
        nodes: reactFlow.getNodes(),
        edges: reactFlow.getEdges(),
      };
      const next = prepareConnectionGraph(
        before,
        {
          ...before,
          edges: appendFlowEdge(
            before.edges,
            params,
            registry.singleInputHandles
          ),
        },
        registry.prepareConnectionGraph
      );
      history.record(
        "Connect",
        () => {
          if (next.nodes !== before.nodes) {
            reactFlow.setNodes(next.nodes);
          }
          reactFlow.setEdges(next.edges);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow, registry, writerStatus]
  );

  // Which frame a drag would join is decided by the dragged node's centre — an
  // invisible rule, so the frame lights up while the pointer is still down.
  const onNodeDrag = React.useCallback(
    (_event: React.MouseEvent, _node: Node, draggedNodes: Node[]) => {
      const draggedIds = draggedNodes.map((node) => node.id);
      reactFlow.setNodes((nodes) => markFrameDropTarget(nodes, draggedIds));
    },
    [reactFlow]
  );

  // A drop resolves membership and refits the frames. It is not recorded:
  // a drag is where you put the card, not a step to walk back.
  const onNodeDragStop = React.useCallback(
    (_event: React.MouseEvent, _node: Node, draggedNodes: Node[]) => {
      const draggedIds = draggedNodes.map((dragged) => dragged.id);
      if (draggedIds.length > 0) {
        reactFlow.setNodes((nodes) =>
          resolveMembershipOnDrop(markFrameDropTarget(nodes, []), draggedIds)
        );
      }
    },
    [reactFlow]
  );

  const isValidConnection: IsValidConnection = React.useCallback(
    (params) => {
      if (presentation) {
        return false;
      }
      // Zones commit on release so a native seat cannot steal the pointer or
      // use a candidate from the previous animation frame.
      if (socketZones && storeApi.getState().connection.inProgress) {
        return false;
      }
      // React Flow joins a socket as soon as the pointer is over its seat, 34
      // units wide, which is well before gravity catches it at 9: that lock
      // put the wire on a socket still beside the cursor, and never held the
      // socket under it. During a drag only the caught socket is valid, so the
      // lock, the release and the socket's valid state all wait for the catch.
      if (
        storeApi.getState().connection.inProgress &&
        !joinsCaughtSocket(params, candidateRef.current)
      ) {
        return false;
      }
      return registry.isValidConnection(
        getNodeKind(reactFlow.getNode(params.source)),
        params.sourceHandle ?? null,
        getNodeKind(reactFlow.getNode(params.target)),
        params.targetHandle ?? null,
        {
          sourceData: isRecord(reactFlow.getNode(params.source)?.data)
            ? reactFlow.getNode(params.source)?.data
            : undefined,
        }
      );
    },
    [candidateRef, presentation, reactFlow, registry, storeApi, socketZones]
  );

  const closePicker = React.useCallback(() => {
    setPicker(null);
  }, []);

  const readGroupMembers = React.useCallback(
    (memberIds: readonly string[]) => {
      const { nodeLookup } = storeApi.getState();
      const importing = $flowMediaImports.get();
      const nodes = memberIds.flatMap((id) => {
        const node = nodeLookup.get(id);
        return node && !importing.has(id) ? [node] : [];
      });
      return buildGroupMembers(nodes, registry.definitions);
    },
    [registry, storeApi]
  );

  const createNodeAtCursor = React.useCallback(
    (
      kind: string,
      client: { x: number; y: number },
      pendingWire: PickerState["pendingWire"],
      presetModelRef?: string
    ) => {
      const definition = registry.definitions.get(kind);
      if (!(definition && allowNodeCreation)) {
        return;
      }
      const issue = modelCreationIssue(definition.initialModelModality);
      if (issue) {
        notifyRef.current?.(issue);
        return;
      }
      const preset = definition.pickerPresets?.find(
        (entry) => entry.modelRef === presetModelRef
      );
      if (
        presetModelRef !== undefined &&
        !(
          preset &&
          modelCatalogModels().some(
            (model) =>
              model.id === presetModelRef &&
              model.operationSummaries?.some(
                ({ availability }) => availability.state === "available"
              )
          )
        )
      ) {
        return;
      }

      const position = reactFlow.screenToFlowPosition(client);
      const group =
        pendingWire && "memberIds" in pendingWire ? pendingWire : null;
      const id = group?.newNodeId ?? crypto.randomUUID();
      const before = {
        nodes: reactFlow.getNodes(),
        edges: reactFlow.getEdges(),
      };
      const appended = {
        nodes: [
          ...before.nodes,
          createFlowNode(
            preset
              ? { ...definition, createState: preset.createState }
              : definition,
            id,
            position
          ),
        ],
        edges: before.edges,
      };
      if (group) {
        const planned = planGroupNodeConnections(
          registry,
          readGroupMembers(group.memberIds),
          kind,
          id
        );
        if (planned.length === 0) {
          return;
        }
        appended.edges = planned.reduce(
          (edges, wire) =>
            appendFlowEdge(edges, wire, registry.singleInputHandles),
          before.edges
        );
      } else if (pendingWire && "targets" in pendingWire) {
        const { targets, fromNodeId, fromSource } = pendingWire;
        const target = targets.find((t) => t.kind === kind);
        if (target) {
          const connection: Connection = fromSource
            ? {
                source: fromNodeId,
                sourceHandle: target.sourceHandle,
                target: id,
                targetHandle: target.targetHandle,
              }
            : {
                source: id,
                sourceHandle: target.sourceHandle,
                target: fromNodeId,
                targetHandle: target.targetHandle,
              };
          const planned = fromSource
            ? planDragWires({
                registry,
                nodes: before.nodes,
                edges: before.edges,
                kind,
                newNodeId: id,
                from: { nodeId: fromNodeId, handle: target.sourceHandle },
              })
            : [];
          appended.edges = (planned.length ? planned : [connection]).reduce(
            (edges, wire) =>
              appendFlowEdge(edges, wire, registry.singleInputHandles),
            before.edges
          );
        }
      }
      const next = prepareConnectionGraph(
        before,
        appended,
        registry.prepareConnectionGraph
      );
      history.record(
        `Add ${preset?.label ?? definition.title}`,
        () => {
          // Request focus before the new node mounts.
          requestNodeAutoFocus(id);
          if (next.nodes !== before.nodes) {
            reactFlow.setNodes(next.nodes);
          }
          reactFlow.setEdges(next.edges);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [allowNodeCreation, history, reactFlow, readGroupMembers, registry]
  );

  const addNodeAt = React.useCallback(
    (kind: string, position: XYPosition): string | null => {
      const definition = registry.definitions.get(kind);
      if (!(definition && allowNodeCreation)) {
        return null;
      }
      const issue = modelCreationIssue(definition.initialModelModality);
      if (issue) {
        notifyRef.current?.(issue);
        return null;
      }
      const id = crypto.randomUUID();
      reactFlow.setNodes((ns) =>
        ns.concat(createFlowNode(definition, id, position) as Node)
      );
      return id;
    },
    [allowNodeCreation, reactFlow, registry]
  );

  // Shared by dragover and drop: dragover needs it to preview the right
  // cursor, drop needs it to decide whether to import. A media node stops
  // its own drop before this runs; every other node kind is refused, because
  // overlaying an LLM or viewer with imported media is not a gesture anyone
  // means.
  const hitTestMediaDrop = React.useCallback(
    (event: React.DragEvent) => {
      const wrapper =
        event.target instanceof Element
          ? event.target.closest(".react-flow__node")
          : null;
      const nodeId =
        wrapper instanceof HTMLElement ? (wrapper.dataset.id ?? null) : null;
      return mediaDropTarget({
        nodeId,
        kindOfNode: (id) => getNodeKind(reactFlow.getNode(id)),
        groupKind: GROUP_KIND,
      });
    },
    [reactFlow]
  );

  const onCanvasDragOver = React.useCallback(
    (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes("Files")) {
        return;
      }
      // A tab that only reads the canvas takes no file, but still cancels
      // the drag, so the browser never opens the file in its place (D3).
      if (!allowNodeCreation) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "none";
        return;
      }
      if (!(onCanvasFileDrop !== undefined || importMedia !== null)) {
        return;
      }
      event.preventDefault();

      // The legacy prop has no hit-test semantics of its own — it always
      // imports — so only the registry-driven path previews a refusal.
      if (onCanvasFileDrop !== undefined) {
        event.dataTransfer.dropEffect = "copy";
        return;
      }

      event.dataTransfer.dropEffect =
        hitTestMediaDrop(event) === "ignore" ? "none" : "copy";
    },
    [allowNodeCreation, hitTestMediaDrop, importMedia, onCanvasFileDrop]
  );

  const onCanvasDrop = React.useCallback(
    (event: React.DragEvent) => {
      if (event.dataTransfer.files.length === 0) {
        return;
      }
      if (!allowNodeCreation) {
        // The dragover was cancelled, so this drop fires; cancelling it too
        // keeps the browser from opening the file in place of the canvas.
        event.preventDefault();
        return;
      }
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      // An application with its own image format gets the drop first.
      if (onCanvasFileDrop) {
        event.preventDefault();
        history.record(
          "Import",
          () => onCanvasFileDrop(event.dataTransfer.files, position, addNodeAt),
          { scope: ALL_SCOPE }
        );
        return;
      }
      if (importMedia === null) {
        return;
      }

      if (hitTestMediaDrop(event) === "ignore") {
        // onCanvasDragOver already cancelled the dragover, so this drop
        // event WILL fire — without preventDefault here the browser performs
        // its own default action (opening the dropped file) and navigates
        // the tab away from the canvas.
        event.preventDefault();
        return;
      }

      event.preventDefault();
      importMedia({
        files: Array.from(event.dataTransfer.files),
        origin: position,
        extraRejected: directoryRejections(event.dataTransfer.items),
      });
    },
    [
      addNodeAt,
      allowNodeCreation,
      history,
      hitTestMediaDrop,
      importMedia,
      onCanvasFileDrop,
      reactFlow,
    ]
  );

  const openFullPickerAt = React.useCallback(
    (clientX: number, clientY: number) => {
      // A tab that only reads the canvas adds no node (D3); this covers the
      // double-click and the touch double-tap.
      if (!allowNodeCreation) {
        return;
      }
      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect) {
        return;
      }
      const models = modelCatalogModels();
      const allItems = registry.order.flatMap((kind) => {
        const definition = registry.definitions.get(kind);
        const item = pickerItemFromDefinition(kind, definition);
        const presets = definition?.pickerPresets ?? [];
        return [
          item,
          ...presets
            .filter((preset) =>
              models.some(
                (model) =>
                  model.id === preset.modelRef &&
                  model.operationSummaries?.some(
                    ({ availability }) => availability.state === "available"
                  )
              )
            )
            .map(({ label, modelRef }) => ({
              ...item,
              label,
              presetModelRef: modelRef,
            })),
        ];
      });
      setPicker({
        screen: {
          x: clientX - containerRect.left,
          y: clientY - containerRect.top,
        },
        client: { x: clientX, y: clientY },
        items: allItems,
        pendingWire: null,
      });
    },
    [allowNodeCreation, registry]
  );

  const onDoubleClick = React.useCallback(
    (e: React.MouseEvent) => {
      if (
        !(
          e.target instanceof Element &&
          e.target.classList.contains("react-flow__pane")
        )
      ) {
        return;
      }
      e.preventDefault();
      openFullPickerAt(e.clientX, e.clientY);
    },
    [openFullPickerAt]
  );

  usePaneDoubleTap(containerRef, openFullPickerAt);

  const onGroupWireDrop = React.useCallback(
    (client: XYPosition, memberIds: readonly string[]) => {
      if (!allowNodeCreation) {
        return;
      }
      const container = containerRef.current;
      // The socket holds pointer capture, so the event target is not the drop
      // surface. Hit-test the release point as seen by this editor.
      const hit = document.elementFromPoint(client.x, client.y);
      if (
        !(
          container &&
          hit?.classList.contains("react-flow__pane") &&
          container.contains(hit)
        )
      ) {
        return;
      }

      const members = readGroupMembers(memberIds);
      const newNodeId = crypto.randomUUID();
      const items = registry.order
        .filter(
          (kind) =>
            planGroupNodeConnections(registry, members, kind, newNodeId)
              .length > 0
        )
        .map((kind) =>
          pickerItemFromDefinition(kind, registry.definitions.get(kind))
        );
      if (items.length === 0) {
        return;
      }

      const rect = container.getBoundingClientRect();
      setPicker({
        screen: { x: client.x - rect.left, y: client.y - rect.top },
        client,
        items,
        pendingWire: { memberIds, newNodeId },
      });
    },
    [allowNodeCreation, readGroupMembers, registry]
  );

  const onConnectEnd = React.useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      if (canceledConnection.current || writerStatus !== "owner") {
        return;
      }
      if (connectionState.isValid) {
        return;
      }

      const releasePoint =
        "changedTouches" in event ? event.changedTouches[0] : event;
      const candidate =
        socketZones && releasePoint && candidateAt
          ? candidateAt(
              reactFlow.screenToFlowPosition({
                x: releasePoint.clientX,
                y: releasePoint.clientY,
              }),
              true
            )
          : candidateRef.current;
      const fromHandleSnap = connectionState.fromHandle;
      const fromNodeSnap = connectionState.fromNode;
      if (candidate && fromHandleSnap && fromNodeSnap) {
        const connection: Connection =
          fromHandleSnap.type === "source"
            ? {
                source: fromNodeSnap.id,
                sourceHandle: fromHandleSnap.id ?? null,
                target: candidate.nodeId,
                targetHandle: candidate.handleId,
              }
            : {
                source: candidate.nodeId,
                sourceHandle: candidate.handleId,
                target: fromNodeSnap.id,
                targetHandle: fromHandleSnap.id ?? null,
              };
        if (
          registry.isValidConnection(
            getNodeKind(reactFlow.getNode(connection.source)),
            connection.sourceHandle,
            getNodeKind(reactFlow.getNode(connection.target)),
            connection.targetHandle,
            {
              sourceData: isRecord(reactFlow.getNode(connection.source)?.data)
                ? reactFlow.getNode(connection.source)?.data
                : undefined,
            }
          )
        ) {
          finishSocketZone(true, connection);
          const before = {
            nodes: reactFlow.getNodes(),
            edges: reactFlow.getEdges(),
          };
          const next = prepareConnectionGraph(
            before,
            {
              ...before,
              edges: appendFlowEdge(
                before.edges,
                connection,
                registry.singleInputHandles
              ),
            },
            registry.prepareConnectionGraph
          );
          history.record(
            "Connect",
            () => {
              if (next.nodes !== before.nodes) {
                reactFlow.setNodes(next.nodes);
              }
              reactFlow.setEdges(next.edges);
            },
            { scope: STRUCTURE_SCOPE }
          );
          if (socketZones && getEdgeStyle() === "orthogonal") {
            // The history step has committed the DOM. Measure the newly
            // wired cards now so their first route sees any shifted rows and
            // handles created by the connection graph transform.
            const existingEdges = new Set(before.edges);
            const affected = new Set<string>();
            for (const edge of next.edges) {
              if (!existingEdges.has(edge)) {
                affected.add(edge.source);
                affected.add(edge.target);
              }
            }
            flushSync(() => measureHandles(affected));
          }
        }
        return;
      }

      finishSocketZone(false);
      if (!allowNodeCreation) {
        return;
      }
      const fromNode = connectionState.fromNode;
      const fromHandle = connectionState.fromHandle;
      if (!(fromNode && fromHandle && fromHandle.id)) {
        return;
      }

      const kind = getNodeKind(fromNode);
      if (!(kind && registry.definitions.has(kind))) {
        return;
      }

      const dragOrigin: DragOrigin = {
        kind,
        handleId: fromHandle.id,
        fromSource: fromHandle.type === "source",
        sourceData:
          fromHandle.type === "source" && isRecord(fromNode.data)
            ? fromNode.data
            : undefined,
      };

      const targets = findCompatibleNodeTargets(registry, dragOrigin);
      if (targets.length === 0) {
        return;
      }

      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect) {
        return;
      }

      let clientX: number;
      let clientY: number;
      if (event instanceof MouseEvent) {
        clientX = event.clientX;
        clientY = event.clientY;
      } else {
        const touch = event.changedTouches[0];
        if (!touch) {
          return;
        }
        clientX = touch.clientX;
        clientY = touch.clientY;
      }

      const pendingWire = {
        targets,
        fromNodeId: fromNode.id,
        fromSource: fromHandle.type === "source",
      };

      if (targets.length === 1) {
        const [only] = targets;
        if (only) {
          createNodeAtCursor(
            only.kind,
            { x: clientX, y: clientY },
            pendingWire
          );
        }
        return;
      }

      const edgeDropItems = targets.map((t) =>
        pickerItemFromDefinition(t.kind, registry.definitions.get(t.kind))
      );
      setPicker({
        screen: {
          x: clientX - containerRect.left,
          y: clientY - containerRect.top,
        },
        client: { x: clientX, y: clientY },
        items: edgeDropItems,
        pendingWire,
      });
    },
    [
      allowNodeCreation,
      candidateRef,
      candidateAt,
      socketZones,
      writerStatus,
      createNodeAtCursor,
      history,
      measureHandles,
      reactFlow,
      registry,
    ]
  );

  const onPickNode = React.useCallback(
    (kind: string, presetModelRef?: string) => {
      if (!picker) {
        return;
      }
      createNodeAtCursor(
        kind,
        picker.client,
        picker.pendingWire,
        presetModelRef
      );
      setPicker(null);
    },
    [picker, createNodeAtCursor]
  );

  const onNodesDelete = React.useCallback(
    (deletedNodes: Node[]) => {
      for (const node of deletedNodes) {
        // The records stay: an undo brings the node back with its versions.
        // `deleteOrphan*Histories` collects them at the next canvas mount.
        clearFlowLlmHistory(canvasId, node.id);
        clearFlowTextEditorHistory(canvasId, node.id);
        clearFlowChatHistory(canvasId, node.id);
        // A deleted chat's reply is lost, and the request with it.
        abortFlowChatStream(node.id);
      }
    },
    [canvasId]
  );

  type PendingNodeDeletion = {
    ids: readonly string[];
    finish: (() => Promise<void>) | null;
  };
  const pendingNodeDeletion = React.useRef<PendingNodeDeletion | null>(null);
  const finishNodeDeletion = React.useCallback(
    (finish: (() => Promise<void>) | null) => {
      finish?.().catch((error: unknown) => {
        console.warn("flow: a node deletion could not be reconciled", error);
        notify?.("The node deletion is still being saved.");
      });
    },
    [notify]
  );
  React.useEffect(
    () => () => {
      const pending = pendingNodeDeletion.current;
      pendingNodeDeletion.current = null;
      pending?.finish?.().catch((error: unknown) => {
        console.warn("flow: a node deletion could not be reconciled", error);
      });
    },
    []
  );

  const onDelete = React.useCallback(
    ({ nodes }: { nodes: Node[] }) => {
      closeDeleteStep();
      const pending = pendingNodeDeletion.current;
      if (
        pending !== null &&
        pending.ids.length === nodes.length &&
        nodes.every(({ id }) => pending.ids.includes(id))
      ) {
        pendingNodeDeletion.current = null;
        finishNodeDeletion(pending.finish);
      }
    },
    [closeDeleteStep, finishNodeDeletion]
  );

  const takedownOf = React.useCallback(
    (node: Node) => registry.definitions.get(node.type ?? "")?.takedown,
    [registry]
  );
  // The nodes whose takedown the person confirmed: the delete they answered
  // goes ahead without asking again, and the ids go once it landed.
  const confirmedDeletesRef = React.useRef<Set<string>>(new Set());
  // The nodes whose takedown runs now: a second answer for any of them (the
  // delete asks again while the node is still there) runs nothing.
  const takingDownRef = React.useRef<Set<string>>(new Set());
  const takeDownAndDelete = React.useCallback(
    async (asked: readonly Node[], nodes: Node[], edges: Edge[]) => {
      const ids = asked.map((node) => node.id);
      if (ids.some((id) => takingDownRef.current.has(id))) {
        return;
      }
      const finish = leavePreparation?.begin("the node deletion");
      if (finish === null) {
        return;
      }
      for (const id of ids) {
        takingDownRef.current.add(id);
      }
      // One notice per answered question, shown until the node is gone: a
      // takedown can wait up to its request's deadline, or for a sign-in.
      const progressId = `${TAKEDOWN_PROGRESS_ID_PREFIX}${ids.join(",")}`;
      const progress = asked
        .map((node) => takedownOf(node)?.progress)
        .find((words) => words !== undefined);
      const dismiss = notify?.dismiss;
      if (progress !== undefined) {
        notify?.(progress, {
          id: progressId,
          busy: true,
          // Without a way to take it down, it leaves at the notice's own time.
          ...(dismiss === undefined
            ? {}
            : { duration: Number.POSITIVE_INFINITY }),
        });
      }
      try {
        for (const node of asked) {
          const takedown = takedownOf(node);
          if (takedown === undefined) {
            continue;
          }
          // A takedown that failed still deletes, with the data as it was;
          // so does one whose write failed: the page is down either way.
          if (await takedown.takeDown(node.data)) {
            try {
              await strictWrite(node.id, (data) => takedown.downData(data), {
                documentKeys: takedown.documentKeys,
              });
            } catch (error: unknown) {
              console.error(
                "flow: a takedown's write failed; deleting anyway",
                error
              );
            }
          }
        }
        for (const id of ids) {
          confirmedDeletesRef.current.add(id);
        }
        await reactFlow.deleteElements({ nodes, edges });
      } finally {
        finish?.();
        for (const id of ids) {
          confirmedDeletesRef.current.delete(id);
          takingDownRef.current.delete(id);
        }
        if (progress !== undefined) {
          dismiss?.(progressId);
        }
      }
    },
    [leavePreparation, notify, reactFlow, strictWrite, takedownOf]
  );

  const approveDelete = React.useCallback(
    async ({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) => {
      if (writerStatus !== "owner") {
        return false;
      }
      if (nodes.length === 0 && edges.length === 0) {
        return true;
      }
      const nodeIds = nodes.map(({ id }) => id);
      if (
        nodeIds.length > 0 &&
        storage.canvases.hasPendingGeneration &&
        (await storage.canvases
          .hasPendingGeneration(canvasId, nodeIds)
          .catch(() => true))
      ) {
        notify?.("Resolve pending generation before deleting these nodes.");
        return false;
      }
      const plan = planCanvasDelete({
        nodes,
        edges,
        // With no notify nothing can ask, so the delete goes ahead as any
        // other: the server's cleanup takes the page down after seven days.
        takedownOf: notify === undefined ? undefined : takedownOf,
        confirmed: confirmedDeletesRef.current,
      });
      if (plan.refusal !== null) {
        notify?.(plan.refusal);
        return false;
      }
      if (plan.ask !== null) {
        const asked = plan.ask.nodes;
        notify?.(plan.ask.question, {
          // A question stays until it is answered or closed.
          duration: Number.POSITIVE_INFINITY,
          action: {
            label: TAKEDOWN_DELETE_LABEL,
            onClick: () => {
              takeDownAndDelete(asked, nodes, edges).catch((error: unknown) => {
                console.error("flow: a delete that takes down failed", error);
              });
            },
          },
        });
        return false;
      }
      const reserve = storage.canvases.reserveNodeDeletion;
      if (nodeIds.length > 0 && reserve !== undefined) {
        if (pendingNodeDeletion.current !== null) {
          return false;
        }
        const doc = canvasDoc.$doc.get();
        const pending: PendingNodeDeletion = {
          ids: nodeIds,
          finish: null,
        };
        pendingNodeDeletion.current = pending;
        try {
          pending.finish = await reserve(canvasId, nodeIds);
          if (
            pendingNodeDeletion.current !== pending ||
            lease.status.get() !== "owner" ||
            canvasDoc.$doc.get() !== doc ||
            nodeIds.some((id) => {
              const node = reactFlow.getNode(id);
              return node === undefined || hasMediaLedgerEntries(node.data);
            })
          ) {
            if (pendingNodeDeletion.current === pending) {
              pendingNodeDeletion.current = null;
            }
            finishNodeDeletion(pending.finish);
            return false;
          }
        } catch (error) {
          if (pendingNodeDeletion.current === pending) {
            pendingNodeDeletion.current = null;
            notify?.(
              error instanceof Error
                ? error.message
                : "Could not verify generation work before deleting these nodes."
            );
          }
          return false;
        }
      }
      // Opens the step for every delete path, the UIKit buttons included, or
      // joins the `record` a keyboard delete already opened. `onDelete`
      // closes it: nothing is removed yet at this point, so a step that
      // closed here would diff an unchanged canvas and record nothing.
      openDeleteStep(plan.label);
      return true;
    },
    [
      canvasDoc,
      canvasId,
      finishNodeDeletion,
      lease,
      notify,
      openDeleteStep,
      reactFlow,
      storage,
      takeDownAndDelete,
      takedownOf,
      writerStatus,
    ]
  );
  const onBeforeDelete = React.useCallback(
    async (request: { nodes: Node[]; edges: Edge[] }) => {
      if (
        request.nodes.some((node) => confirmedDeletesRef.current.has(node.id))
      ) {
        // The takedown's activity already owns this deletion.
        return approveDelete(request);
      }
      const finish = leavePreparation?.begin("the node deletion");
      if (finish === null) {
        return false;
      }
      try {
        return await approveDelete(request);
      } finally {
        finish?.();
      }
    },
    [approveDelete, leavePreparation]
  );

  // A wire is being pulled, by React Flow's own connection drag or a group
  // wire drag: the cursor closes into a grabbing hand for the whole gesture.
  const connecting = useStore((state) => state.connection.inProgress);
  const clickConnecting = useStore(
    (state) =>
      sandbox !== undefined && state.connectionClickStartHandle !== null
  );
  useFlowGestureController({
    presentation,
    onController,
    ready: migratedGraph !== null,
    canPresent,
    canConnect: canPresentConnection,
    resetCancellation: () => {
      canceledConnection.current = false;
      candidateRef.current = null;
    },
    onCancel: () => {
      canceledConnection.current = true;
      candidateRef.current = null;
      finishSocketZone(false);
    },
    readCandidate: () => candidateRef.current,
    sampleCandidate,
    restPositionOf,
    atRest: () => !gravityHeld.current?.size,
    commit: (connection, isCurrent) => {
      if (!(isCurrent() && canPresentConnection(connection))) {
        return null;
      }
      return history.record(
        "Connect",
        () => {
          if (!(isCurrent() && canPresentConnection(connection))) {
            return null;
          }
          const state = storeApi.getState();
          const edges = appendFlowEdge(
            state.edges,
            connection,
            registry.singleInputHandles
          );
          const edge = edges.at(-1);
          if (!edge || edges.length !== state.edges.length + 1) {
            return null;
          }
          // No React Flow edge update is queued here: ownership and occupancy
          // were checked against the batch already drained by the controller.
          state.setEdges(edges);
          const committed = storeApi.getState().edgeLookup.get(edge.id);
          if (committed === edge) {
            finishSocketZone(true, connection);
            return { ...edge };
          }
          return null;
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
  });
  React.useEffect(() => {
    if (
      !(((socketZones || sandbox) && connecting) || clickConnecting) ||
      presentation
    ) {
      return;
    }
    const cancel = () => {
      if (sandbox) {
        storeApi.setState({ connectionClickStartHandle: null });
      }
      if (!storeApi.getState().connection.inProgress) {
        return;
      }
      canceledConnection.current = true;
      candidateRef.current = null;
      finishSocketZone(false);
      // XYFlow removes its native drag listeners only on release. Drain them
      // while the cancellation guard is set, including a touch released
      // outside this document after focus loss. The next drag starts clean.
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      document.dispatchEvent(new Event("touchend", { bubbles: true }));
      storeApi.getState().cancelConnection();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    document.addEventListener("keydown", key, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("pointercancel", cancel);
    return () => {
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [
    candidateRef,
    clickConnecting,
    connecting,
    presentation,
    sandbox,
    socketZones,
    storeApi,
  ]);
  const groupWireDragging = useNanoStore($groupWireDragActive);
  const wireDragging = connecting || groupWireDragging;

  if (migratedGraph === null) {
    return (
      <div
        className={cn(
          // touch-manipulation: without it the browser spends the second tap on
          // double-tap zoom instead of letting the picker gesture through.
          "relative h-full w-full touch-manipulation overflow-hidden",
          slice && "slice-cursor",
          wireDragging && "wire-drag-cursor"
        )}
        ref={containerRef}
      >
        {/* React Flow's root class, without React Flow: the controls'
            stylesheet is scoped under it, and without it the chips lose
            their offsets and jump into place once the canvas loads. */}
        <div className="react-flow">
          {starField ? <StarBackground layers={starField} /> : null}
          {driftField ? <DriftBackground spec={driftField} /> : null}
          {presentation || sandbox ? null : <FlowControls />}
        </div>
      </div>
    );
  }

  const canvas = (
    <div
      className={cn(
        // touch-manipulation: without it the browser spends the second tap on
        // double-tap zoom instead of letting the picker gesture through.
        "relative h-full w-full touch-manipulation overflow-hidden",
        (slice || scissors) && "slice-cursor",
        bands && "cursor-crosshair",
        wireDragging && "wire-drag-cursor"
      )}
      ref={containerRef}
    >
      <CanvasDocProvider
        classifier={classifier}
        liveRemoteMotionReady={liveRemoteMotionReady}
        retiredNodeKinds={registry.retiredNodeKinds}
      >
        <ReactFlow
          autoPanOnConnect={presentation ? false : undefined}
          autoPanOnNodeDrag={presentation ? false : undefined}
          colorMode={theme}
          // The dragged wire is drawn as the edge it becomes, in either style:
          // routed when orthogonal (never the one diagonal on a right-angled
          // canvas), a bezier into the socket centre when curved, and tinted by
          // its source socket in both.
          connectionLineComponent={FlowConnectionLine}
          connectionRadius={0}
          defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
          defaultEdges={migratedInitialEdges.edges}
          defaultNodes={
            presentation
              ? hydratedInitialNodes.map((node) => ({
                  ...node,
                  connectable: false,
                  draggable: false,
                  selectable: false,
                  deletable: false,
                }))
              : hydratedInitialNodes
          }
          defaultViewport={initialViewport ?? undefined}
          deleteKeyCode={null}
          edgesFocusable={presentation ? false : undefined}
          edgeTypes={edgeTypes}
          elementsSelectable={writerStatus === "owner"}
          fitView={initialViewport ? undefined : true}
          fitViewOptions={FIT_VIEW_OPTIONS}
          isValidConnection={isValidConnection}
          minZoom={presentation || sandbox ? 0.01 : 0.2}
          // React Flow renders its connection preview only while this global
          // flag is true. Presentation keeps every node's own handles locked.
          nodesConnectable={
            writerStatus === "owner" || presentation !== undefined
          }
          nodesDraggable={writerStatus === "owner"}
          nodesFocusable={presentation ? false : undefined}
          nodeTypes={registry.nodeTypes}
          onBeforeDelete={onBeforeDelete}
          onClickConnectStart={
            sandbox
              ? () => {
                  canceledConnection.current = false;
                }
              : undefined
          }
          onConnect={onConnect}
          onConnectEnd={onConnectEnd}
          onConnectStart={() => {
            canceledConnection.current = false;
          }}
          onDelete={onDelete}
          onDoubleClick={onDoubleClick}
          onDragOver={onCanvasDragOver}
          onDrop={onCanvasDrop}
          onMoveEnd={presentation ? undefined : onMoveEnd}
          onMoveStart={
            sandbox
              ? (event) => {
                  if (event) {
                    sandbox.onCameraInput();
                  }
                }
              : undefined
          }
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          onNodesDelete={onNodesDelete}
          panActivationKeyCode={fixedCamera ? null : undefined}
          panOnDrag={fixedCamera ? false : undefined}
          panOnScroll={presentation ? false : undefined}
          preventScrolling={presentation || sandbox ? false : undefined}
          proOptions={PRO_OPTIONS}
          selectionKeyCode={presentation ? null : undefined}
          selectionOnDrag={presentation ? false : undefined}
          zoomActivationKeyCode={fixedCamera ? null : undefined}
          zoomOnDoubleClick={false}
          zoomOnPinch={fixedCamera ? false : undefined}
          zoomOnScroll={presentation || sandbox ? false : undefined}
        >
          {gridColors === undefined ? (
            <Background />
          ) : gridColors === null ? null : (
            <>
              {/* Distinct `id`s are required: React Flow derives the SVG pattern
              id from `pattern-${rfId}${id}`, so two Backgrounds without one
              emit duplicate ids and the browser paints the first pattern
              twice — the major grid never appears. */}
              <Background
                color={gridColors.minor}
                gap={26}
                id="grid-minor"
                variant={BackgroundVariant.Lines}
              />
              <Background
                color={gridColors.major}
                gap={130}
                id="grid-major"
                variant={BackgroundVariant.Lines}
              />
            </>
          )}
          {starField ? <StarBackground layers={starField} /> : null}
          {driftField ? <DriftBackground spec={driftField} /> : null}
          {presentation || sandbox ? null : (
            <FlowControls
              bands={
                writerStatus === "owner"
                  ? { on: bands, onToggle: toggleBands }
                  : undefined
              }
              scissors={
                writerStatus === "owner"
                  ? { on: scissors, onToggle: toggleScissors }
                  : undefined
              }
            />
          )}
          {socketZones ? <SocketZones socketFor={groupPreviewSocket} /> : null}
          <FlowAutosaveWatcher onChange={scheduleAutosave} />
          <EdgeRoutePublisher additionalRequests={promptRouteRequests} />
          <WireBands
            active={bands}
            containerRef={containerRef}
            enabled={writerStatus === "owner"}
            onExit={exitBands}
            onToggle={toggleBands}
          />
          <CascadeBlockNotice />
          <SelectionGroupOverlay
            onDelete={deleteSelection}
            onGroup={allowNodeCreation ? groupSelection : undefined}
            touchMarqueeActive={marquee !== null}
            writerStatus={writerStatus}
          />
          <EdgeLabelRenderer>
            {registry.textImportKind === undefined ? null : (
              <ChatPromptEdges textEditorKind={registry.textImportKind} />
            )}
            <GroupWirePreview
              params={GRAVITY_PARAMS}
              socketFor={groupPreviewSocket}
            />
          </EdgeLabelRenderer>
        </ReactFlow>
        <NodePanelLayer
          host={panelHost}
          registry={registry}
          writerStatus={writerStatus}
        />
      </CanvasDocProvider>

      {slice && slice.points.length > 1 ? (
        <SliceLine points={slice.points} />
      ) : null}
      {marquee ? <MarqueeRect rect={marquee} /> : null}

      {picker && (
        <NodePicker
          items={picker.items}
          onClose={closePicker}
          onPick={onPickNode}
          screenPosition={picker.screen}
        />
      )}
    </div>
  );
  return (
    <GroupWireDropContext.Provider value={onGroupWireDrop}>
      {canvas}
    </GroupWireDropContext.Provider>
  );
}
