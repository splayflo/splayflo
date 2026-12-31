import type { Version } from "@splayflo/uikit";
import { Node, TextEditorNode, toast } from "@splayflo/uikit";
import {
  type Node as RFNode,
  useStore as useFlowStore,
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useUpdateNodeInternals,
} from "@xyflow/react";
import * as React from "react";
import type { SyncClaim } from "@/canvasDoc/syncClaim";
import { takeSyncClaim } from "@/canvasDoc/takeSyncClaim";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { NodeNameSparkle } from "@/editor/components/NodeNameSparkle/NodeNameSparkle";
import { UnreadableHistoryPanel } from "@/editor/components/UnreadableHistoryPanel/UnreadableHistoryPanel";
import type { FinishCanvasActivity } from "@/editor/createLeavePreparation";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useSandboxMode } from "@/editor/FlowInteractionContext";
import {
  useFlowLeavePreparation,
  useFlowWorkBlocked,
} from "@/editor/FlowPersistenceContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { mediaRejectionMessage } from "@/media/mediaRejectionMessage";
import { fileNameToNodeName } from "@/naming/fileNameToNodeName";
import {
  CHAT_NODE_KIND,
  CHAT_PROMPT_TARGET_HANDLE,
} from "@/nodes/chat/constants";
import { readChatNodeData } from "@/nodes/chat/readChatNodeData";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { SyncHandle } from "@/storage/synced/types";
import { useLeaseStatus } from "@/storage/useLeaseStatus";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import {
  clearNodeAutoFocus,
  isNodeAutoFocusRequested,
} from "@/stores/flowNodeAutoFocus";
import { $flowRuns } from "@/stores/flowRuns";
import { findMostRecentImportedVersion } from "@/textEditorHistory/findMostRecentImportedVersion";
import type { TextImportCandidate } from "@/textEditorHistory/types";
import {
  MAX_IMPORTED_TEXT_BYTES,
  TEXT_FILE_ACCEPT,
  TEXT_FILE_EXTENSIONS,
} from "@/textFiles/constants";
import { isTextFile } from "@/textFiles/isTextFile";
import { fingerprintText } from "@/utils/fingerprintText";
import { getNodeKind } from "@/utils/getNodeKind";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { SavedTextEditorNode } from "./SavedTextEditorNode";
import { getTextEditorNodeState } from "./textEditorNodeDefinition";
import type { TextEditorNodeRuntimeConfig } from "./types";
import { useTextEditorHistory } from "./useTextEditorHistory/useTextEditorHistory";
import { versionOriginLabel } from "./versionOriginLabel/versionOriginLabel";

const NO_NEWER_VERSION_REASON = "Nothing new to import.";
const LOADING_REASON = "Loading text editor history…";
const SAVING_REASON = "Saving…";
const NOT_IMPORTABLE_REASON = "No importable content yet.";
const NOT_A_TEXT_FILE_HINT = `Open a ${TEXT_FILE_EXTENSIONS.join(", ")} file.`;

const text = (value: unknown): string =>
  typeof value === "string" ? value : "";

/** An import this device claimed and won (sync spec §9, "Claims"), waiting until the node can take it. */
type ClaimedImport = {
  candidate: TextImportCandidate;
  sourceNodeId: string;
  sourceHandle: string;
};

export type TextEditorFlowNodeProps = {
  id: string;
  data: RFNode<Record<string, unknown>>["data"];
  dragging?: boolean;
  config: TextEditorNodeRuntimeConfig;
};

function TextEditorFlowNodeComponent({
  id,
  data,
  dragging,
  config,
}: TextEditorFlowNodeProps) {
  const { handles, resolveCandidate } = config;
  const canvasId = useFlowCanvasId();
  const sandbox = useSandboxMode();
  const preparation = useFlowLeavePreparation();
  const workBlocked = useFlowWorkBlocked();
  const reactFlow = useReactFlow();
  const { setNodes } = reactFlow;
  const linkedFromChat = useFlowStore((state) =>
    [...state.nodeLookup.values()].some(
      (node) =>
        getNodeKind(node) === CHAT_NODE_KIND &&
        Object.values(readChatNodeData(node.data).promptLinks).includes(id)
    )
  );
  const updateNodeInternals = useUpdateNodeInternals();
  React.useEffect(() => {
    updateNodeInternals(id);
  }, [id, linkedFromChat, updateNodeInternals]);

  const value = text(data.value);
  const namingState = useNodeName(id, "textEditor", data);
  const naming = namingState.titleProps;

  const importConnections = useNodeConnections({
    handleType: "target",
    handleId: handles.input,
  });
  const firstImportConnection = importConnections.at(0) ?? null;

  // One upstream source, so one entry from each whole-record store.
  const sourceIds = React.useMemo(
    () => (firstImportConnection ? [firstImportConnection.source] : []),
    [firstImportConnection]
  );
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const llmHistories = useStoreSlice(
    $flowLlmHistories,
    (all) =>
      pickRecordKeys(
        all,
        sourceIds.map((nodeId) => llmHistoryKey(canvasId, nodeId))
      ),
    shallowEqualRecords
  );
  const sourceNode = useNodesData(firstImportConnection?.source ?? "");
  const sourceHandle = firstImportConnection?.sourceHandle ?? null;

  const llmHistory = sourceNode
    ? (llmHistories[llmHistoryKey(canvasId, sourceNode.id)] ?? null)
    : null;

  const candidate = React.useMemo(
    () =>
      resolveCandidate({
        sourceNode: sourceNode ?? undefined,
        sourceHandle,
        runs,
        llmHistory,
      }),
    [resolveCandidate, sourceNode, sourceHandle, runs, llmHistory]
  );

  const project = React.useCallback(
    (markdown: string) =>
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === id
            ? { ...node, data: { ...node.data, value: markdown } }
            : node
        )
      ),
    [id, setNodes]
  );

  const history = useTextEditorHistory({
    canvasId,
    nodeId: id,
    initialValue: value,
    project,
    notify: toast.error,
  });

  const [dirty, setDirty] = React.useState(false);

  // A version chosen outside this node (a viewer's check button) changes the
  // selection in the history store without writing its text into the node.
  // Write it here, but never over an unsaved draft: TextEditorNode replaces its
  // draft whenever `value` changes, and its own picker is locked while a draft
  // exists for the same reason. The choice lands once the draft is saved or
  // discarded.
  const selectedMarkdown =
    history.selectedVersion?.markdown ??
    (history.history?.versions.length === 0 &&
    history.history.nextVersionNumber > 1 &&
    !history.unreadableReason
      ? ""
      : null);
  React.useEffect(() => {
    if (
      !history.isHydrated ||
      history.isPending ||
      dirty ||
      selectedMarkdown === null ||
      selectedMarkdown === value
    ) {
      return;
    }
    project(selectedMarkdown);
  }, [
    dirty,
    history.isHydrated,
    history.isPending,
    project,
    selectedMarkdown,
    value,
  ]);
  const importedConnectionIdRef = React.useRef<string | null>(null);
  const importSeededRef = React.useRef(false);

  const storage = useFlowStorage();
  const canvasDoc = useCanvasDoc();
  const lease = useOptionalCanvasLease();
  const [claimedImport, setClaimedImport] =
    React.useState<ClaimedImport | null>(null);
  const claimedActivity = React.useRef<FinishCanvasActivity | undefined>(
    undefined
  );
  const claimControllers = React.useRef(new Set<AbortController>());
  React.useEffect(
    () => () => {
      for (const controller of claimControllers.current) {
        controller.abort();
      }
      claimControllers.current.clear();
      claimedActivity.current?.();
      claimedActivity.current = undefined;
    },
    []
  );

  /**
   * The synced kind's claim on an import (sync spec §9, "Claims"): keyed by
   * the wire and the candidate's revision, written through the store by the
   * owner only, read from the document. A won claim is imported once the
   * node can take it; a lost one leaves it to the device that won.
   */
  const claimImport = React.useCallback(
    (sync: SyncHandle, connectionId: string, claimed: ClaimedImport) => {
      const finish = preparation?.begin("the connected text import");
      if (finish === null) {
        return;
      }
      const controller = new AbortController();
      claimControllers.current.add(controller);
      takeSyncClaim({
        key: fingerprintText(
          `${connectionId}\u0000${claimed.candidate.revisionKey}`
        ),
        deviceId: storage.deviceId(),
        status: sync.$status,
        read: () => canvasDoc.dataValue(id, "importClaim"),
        write: (claim: SyncClaim) => {
          if (lease?.status.get() !== "owner") {
            return;
          }
          setNodes((nodes) =>
            nodes.map((node) =>
              node.id === id
                ? { ...node, data: { ...node.data, importClaim: claim } }
                : node
            )
          );
        },
        signal: controller.signal,
      })
        .then(
          (won) => {
            if (!won || controller.signal.aborted) {
              finish?.();
              return;
            }
            claimedActivity.current?.();
            claimedActivity.current = finish;
            setClaimedImport(claimed);
          },
          () =>
            finish?.(
              new Error(
                "Could not finish checking the connected text import. Try again."
              )
            )
        )
        .finally(() => claimControllers.current.delete(controller));
    },
    [canvasDoc, id, lease, preparation, setNodes, storage]
  );

  // A connection that already exists when a stored history hydrates was handled
  // in an earlier session, so it must not import again on this mount. Without
  // this, a reload re-runs the initial import and a deleted imported version
  // comes back. A connection made later in the session has a different edge id,
  // so it still imports.
  React.useEffect(() => {
    if (importSeededRef.current || !history.isHydrated) {
      return;
    }
    importSeededRef.current = true;
    if ((history.history?.versions.length ?? 0) > 0) {
      importedConnectionIdRef.current = firstImportConnection?.edgeId ?? null;
    }
  }, [history.isHydrated, history.history, firstImportConnection?.edgeId]);

  React.useEffect(() => {
    const connectionId = firstImportConnection?.edgeId ?? null;
    if (connectionId === null) {
      importedConnectionIdRef.current = null;
      return;
    }
    if (connectionId === importedConnectionIdRef.current) {
      return;
    }
    if (
      !history.isHydrated ||
      history.isPending ||
      workBlocked ||
      preparation?.isBlocked() ||
      dirty ||
      candidate === null ||
      sourceNode === null ||
      sourceHandle === null
    ) {
      // Not ready yet — leave the ref unset so the effect re-evaluates once
      // hydration/candidate resolution catches up, instead of marking this
      // connection as handled before it was ever imported.
      return;
    }
    // Set before the synced kind's claim too: a device that skips on a claim
    // sets it as an import would (sync spec §9).
    importedConnectionIdRef.current = connectionId;
    if (storage.sync !== null) {
      // A reader takes no claim and reads none: claims are owner only, and an
      // owner tab of this browser writes this device's id, which a reader
      // would read back as its own win and import (sync spec §9, row 25).
      if (lease?.status.get() !== "owner") {
        return;
      }
      claimImport(storage.sync, connectionId, {
        candidate,
        sourceNodeId: sourceNode.id,
        sourceHandle,
      });
      return;
    }
    const finish = preparation?.begin("the connected text import");
    if (finish === null) {
      return;
    }
    history.appendImport(candidate, sourceNode.id, sourceHandle).then(
      (written) =>
        finish?.(
          written
            ? undefined
            : new Error("Could not save the connected text import.")
        ),
      () => finish?.(new Error("Could not save the connected text import."))
    );
  }, [
    candidate,
    claimImport,
    dirty,
    firstImportConnection?.edgeId,
    history,
    lease,
    preparation,
    sourceHandle,
    sourceNode,
    storage.sync,
    workBlocked,
  ]);

  // A won claim never imports over a draft, as today's import never does:
  // TextEditorNode replaces its draft whenever `value` changes, and the person
  // may start typing inside the claim's settle. It lands once the draft is
  // saved or discarded.
  React.useEffect(() => {
    if (claimedImport === null) {
      return;
    }
    if (dirty) {
      if (workBlocked) {
        claimedActivity.current?.(
          new Error(
            "The connected text import is waiting for your Text Editor draft. Save or discard it before updating."
          )
        );
      }
      return;
    }
    const finish = claimedActivity.current;
    claimedActivity.current = undefined;
    setClaimedImport(null);
    history
      .appendImport(
        claimedImport.candidate,
        claimedImport.sourceNodeId,
        claimedImport.sourceHandle
      )
      .then(
        (written) =>
          finish?.(
            written
              ? undefined
              : new Error("Could not save the connected text import.")
          ),
        () => finish?.(new Error("Could not save the connected text import."))
      );
  }, [claimedImport, dirty, history, workBlocked]);

  const isOutWired =
    useNodeConnections({
      handleType: "source",
      handleId: handles.out,
    }).length > 0;

  const mostRecentImportedRevisionKey = React.useMemo(() => {
    if (!(sourceNode && sourceHandle && history.history)) {
      return null;
    }
    const match = findMostRecentImportedVersion(
      history.history,
      sourceNode.id,
      sourceHandle
    );
    return match && match.origin.type === "import"
      ? match.origin.sourceRevisionKey
      : null;
  }, [history.history, sourceNode, sourceHandle]);

  const revisionDiffers =
    candidate !== null &&
    candidate.revisionKey !== mostRecentImportedRevisionKey;

  const refreshEnabled =
    history.isHydrated &&
    !dirty &&
    !history.isPending &&
    candidate !== null &&
    revisionDiffers;

  const refreshDisabledReason = (() => {
    if (!history.isHydrated) {
      return LOADING_REASON;
    }
    if (history.isPending) {
      return SAVING_REASON;
    }
    if (candidate === null) {
      return NOT_IMPORTABLE_REASON;
    }
    if (!revisionDiffers) {
      return NO_NEWER_VERSION_REASON;
    }
    return "";
  })();

  // Only the nodes a version was imported from can change a version label, and
  // useNodesData ignores position changes. Subscribing to the whole node array
  // (useNodes) re-rendered this node — and its Tiptap editor — on every frame
  // of any drag on the canvas.
  const originSourceIdKey = (history.history?.versions ?? [])
    .flatMap((version) =>
      version.origin.type === "import" ? [version.origin.sourceNodeId] : []
    )
    .join("\u0000");
  const originSourceIds = React.useMemo(
    () => (originSourceIdKey === "" ? [] : originSourceIdKey.split("\u0000")),
    [originSourceIdKey]
  );
  const originSourceNodes = useNodesData(originSourceIds);

  const historyVersions: Version[] = React.useMemo(
    () =>
      (history.history?.versions ?? []).map((version, index) => ({
        id: version.id,
        displayId: version.number,
        timestamp: new Date(version.createdAt).toLocaleString(),
        tag: index === 0 ? "Latest" : undefined,
        label: versionOriginLabel(version.origin, originSourceNodes),
      })),
    [history.history, originSourceNodes]
  );

  const { appendFile } = history;
  const openFile = React.useCallback(
    async (file: File) => {
      if (sandbox || preparation?.isBlocked()) {
        return;
      }
      if (!isTextFile(file)) {
        toast.error(`${file.name} is not a text file. ${NOT_A_TEXT_FILE_HINT}`);
        return;
      }
      if (file.size > MAX_IMPORTED_TEXT_BYTES) {
        toast.error(
          mediaRejectionMessage([
            { name: file.name, reason: "text-too-large" },
          ]) ?? file.name
        );
        return;
      }
      const finish = preparation?.begin("the Text Editor file import");
      if (finish === null) {
        return;
      }
      let failure: Error | undefined;
      try {
        const markdown = await file.text();
        if (markdown.trim() === "") {
          failure = new Error(`${file.name} is empty.`);
          toast.error(failure.message);
          return;
        }
        // Named before the text lands: auto-naming starts once the value turns
        // non-empty and skips a node that already has a name.
        const fileNodeName = fileNameToNodeName(file.name);
        if (fileNodeName !== null) {
          setNodes((nodes) =>
            nodes.map((node) =>
              node.id === id &&
              node.data.name === "" &&
              node.data.nameCleared === false
                ? { ...node, data: { ...node.data, name: fileNodeName } }
                : node
            )
          );
        }
        if (!(await appendFile(markdown, file.name))) {
          failure = new Error(
            "Could not save the opened file as a Text Editor version."
          );
        }
      } catch {
        failure = new Error(`${file.name}: could not be read`);
        toast.error(failure.message);
      } finally {
        finish?.(failure);
      }
    },
    [appendFile, id, preparation, sandbox, setNodes]
  );

  const nodeState = getTextEditorNodeState(value);
  usePublishNodeState(id, nodeState);

  // Read during the first render because Tiptap only honours autofocus while
  // the editor is being created; the effect then consumes the request so a
  // remount of this node does not steal focus later.
  const [autoFocus] = React.useState(() => isNodeAutoFocusRequested(id));
  React.useEffect(() => {
    if (autoFocus) {
      clearNodeAutoFocus(id);
    }
  }, [autoFocus, id]);

  return (
    <TextEditorNode
      autoFocus={autoFocus}
      chatOriginHandleId={
        linkedFromChat ? CHAT_PROMPT_TARGET_HANDLE : undefined
      }
      headerActions={<NodeCloseButton />}
      hint={typeof data.helpText === "string" ? data.helpText : undefined}
      history={{
        versions: historyVersions,
        selectedId: history.selectedVersion?.id ?? null,
        // `isPending` is not here: the history hook queues a second select or
        // delete behind the first, and a disabled picker closes its list,
        // which would end the user's run of deletes after the first.
        disabled: !history.isHydrated,
        onSelect: (versionId) => {
          if (typeof versionId !== "string") {
            return;
          }
          history.selectVersion(versionId).catch(() => {
            // selectVersion already reports its own failures via notify.
          });
        },
        onDelete: (versionId) => {
          if (typeof versionId !== "string") {
            return;
          }
          history.deleteVersion(versionId).catch(() => {
            // deleteVersion already reports its own failures via notify.
          });
        },
      }}
      importControl={{
        handleId: handles.input,
        socketState: socketStateForRow({
          isRunning: false,
          isWired: importConnections.length > 0,
        }),
        refreshVisible: importConnections.length > 0,
        refreshDisabled: !refreshEnabled,
        refreshDisabledReason,
        onRefresh: () => {
          if (!(sourceNode && sourceHandle && candidate)) {
            return;
          }
          const connectionId = firstImportConnection?.edgeId ?? null;
          history
            .appendImport(candidate, sourceNode.id, sourceHandle)
            .then(() => {
              importedConnectionIdRef.current = connectionId;
            })
            .catch(() => {
              // appendImport reports and rolls back its own persistence failures.
            });
        },
      }}
      isSaving={history.isPending}
      lifted={dragging}
      naming={{
        ...naming,
        nameAction: (
          <NodeNameSparkle
            canName={value.trim() !== ""}
            disabledReason={
              sandbox ? "AI naming is disabled in this demo." : undefined
            }
            hasSource
            isPending={namingState.isNaming}
            nodeId={id}
            onRequest={() => namingState.requestName({ text: value })}
          />
        ),
      }}
      onCommit={history.appendManual}
      onDirtyChange={setDirty}
      openFile={{
        accept: TEXT_FILE_ACCEPT,
        disabled: sandbox || !history.isHydrated || history.isPending,
        disabledReason: sandbox
          ? "File import is disabled in this demo."
          : undefined,
        onFile: (file) => {
          openFile(file).catch(() => {
            // appendFile reports and rolls back its own persistence failures.
          });
        },
      }}
      registerDraftSave={preparation?.registerDraft}
      resizable
      state={nodeState}
      title={naming.kind}
      value={value}
    >
      {history.unreadableReason === null ? null : (
        <UnreadableHistoryPanel
          onStartNew={history.startNewHistory}
          reason={history.unreadableReason}
        />
      )}
      <Node.OutputRow
        {...DATATYPE_SOCKETS.markdown}
        handleId={handles.out}
        label="Markdown"
        socketState={socketStateForRow({
          isRunning: false,
          isWired: isOutWired,
        })}
      />
    </TextEditorNode>
  );
}

function InspectableTextEditorNode(props: TextEditorFlowNodeProps) {
  const writer = useLeaseStatus() === "owner";
  return writer ? (
    <TextEditorFlowNodeComponent {...props} />
  ) : (
    <SavedTextEditorNode {...props} />
  );
}

function TextEditorFlowNodeView(props: TextEditorFlowNodeProps) {
  return props.config.allowReaderInspection ? (
    <InspectableTextEditorNode {...props} />
  ) : (
    <TextEditorFlowNodeComponent {...props} />
  );
}

export const TextEditorFlowNode = React.memo(
  TextEditorFlowNodeView,
  (prev, next) =>
    prev.id === next.id &&
    prev.data === next.data &&
    prev.dragging === next.dragging &&
    prev.config === next.config
);
