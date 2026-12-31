import { useStore } from "@nanostores/react";
import {
  type Edge,
  type Node,
  useEdges,
  useReactFlow,
  useStore as useReactFlowStore,
} from "@xyflow/react";
import * as React from "react";
import { nameImageDataUrl } from "@/assets/nameImageDataUrl";
import type { SyncClaim } from "@/canvasDoc/syncClaim";
import { takeSyncClaim } from "@/canvasDoc/takeSyncClaim";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import {
  useFlowLeavePreparation,
  useFlowWorkBlocked,
} from "@/editor/FlowPersistenceContext";
import { NAME_REQUEST_CONCURRENCY } from "@/media/constants";
import { fileNameToNodeName } from "@/naming/fileNameToNodeName";
import { watchAutoNameInputs } from "@/naming/watchAutoNameInputs";
import type { NameSourceResult } from "@/nodes/nameSources/types";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { isVisionNamingSkipped } from "@/stores/flowMediaNamingSkips";
import {
  $flowNameAdapter,
  type NameAdapter,
  type NameRoute,
} from "@/stores/flowNameAdapter";
import { $flowNameEditing } from "@/stores/flowNameEditing";
import { markNameArrived } from "@/stores/flowNameHighlights";
import { $flowRuns } from "@/stores/flowRuns";
import { createTaskQueue } from "@/utils/createTaskQueue/createTaskQueue";
import { fingerprintText } from "@/utils/fingerprintText";
import { getNodeKind } from "@/utils/getNodeKind";
import { namingNodesEqual } from "./namingNodesEqual";
import { usedCanvasNames } from "./usedCanvasNames";

type AutoNameNode = Node<Record<string, unknown>>;
type AutoNameEdge = Edge<Record<string, unknown>>;

function sourceKey(source: NameSourceResult | null): string | null {
  return source === null ? null : nameSourceKey(source);
}

function nameSourceKey(source: NameSourceResult): string {
  if ("text" in source) {
    return `text:${source.text}`;
  }
  if ("imageAssetId" in source) {
    return `image:${source.imageAssetId}`;
  }
  return `file:${source.fileName}`;
}

function isNameEligible(
  node: AutoNameNode | undefined,
  writerStatus: "owner" | "reader" | "unsupported",
  editing: ReadonlySet<string>
): node is AutoNameNode {
  return Boolean(
    node &&
      writerStatus === "owner" &&
      typeof node.data.name === "string" &&
      node.data.name === "" &&
      node.data.nameCleared === false &&
      !editing.has(node.id)
  );
}

function isDebouncedMediaNode(node: AutoNameNode): boolean {
  return getNodeKind(node) === "llmImage";
}

export function useAutoNodeNames(
  writerStatus: "owner" | "reader" | "unsupported"
): void {
  const registry = useFlowRegistry();
  const preparation = useFlowLeavePreparation();
  const workBlocked = useFlowWorkBlocked();
  const storage = useFlowStorage();
  const { get: getMedia } = storage.media;
  const canvasDoc = useCanvasDoc();
  // Not useNodes(): that compares node identity, which React Flow replaces on
  // every mousemove of a drag. See namingNodesEqual.
  const nodes: AutoNameNode[] = useReactFlowStore(
    (state) => state.nodes,
    namingNodesEqual
  );
  const edges = useEdges<AutoNameEdge>();
  const reactFlow = useReactFlow<AutoNameNode, AutoNameEdge>();
  const adapter = useStore($flowNameAdapter);
  const editing = useStore($flowNameEditing);
  const runs = useStore($flowRuns);
  const completions = useStore($flowLlmCompletions);

  const previousSources = React.useRef(new Map<string, string | null>());
  const pendingTimers = React.useRef(
    new Map<string, ReturnType<typeof setTimeout>>()
  );
  const inFlight = React.useRef(new Set<string>());
  const controllers = React.useRef(new Map<string, AbortController>());
  const inputWatcher = React.useRef<ReturnType<
    typeof watchAutoNameInputs
  > | null>(null);
  const localInputs = React.useRef(new Set<string>());
  React.useLayoutEffect(() => {
    if (storage.sync === null) {
      return;
    }
    const unsubscribe = canvasDoc.$doc.subscribe((doc) => {
      inputWatcher.current?.stop();
      inputWatcher.current = null;
      localInputs.current.clear();
      for (const timer of pendingTimers.current.values()) {
        clearTimeout(timer);
      }
      pendingTimers.current.clear();
      for (const controller of controllers.current.values()) {
        controller.abort();
      }
      if (!doc) {
        return;
      }
      inputWatcher.current = watchAutoNameInputs(doc, (id, local) => {
        if (local) {
          localInputs.current.add(id);
          return;
        }
        localInputs.current.delete(id);
        clearTimeout(pendingTimers.current.get(id));
        pendingTimers.current.delete(id);
        controllers.current.get(id)?.abort();
      });
    });
    return () => {
      unsubscribe();
      inputWatcher.current?.stop();
      inputWatcher.current = null;
    };
  }, [canvasDoc, storage.sync]);
  const adapterRef = React.useRef<NameAdapter | null>(adapter);
  adapterRef.current = adapter;
  const editingRef = React.useRef(editing);
  editingRef.current = editing;
  // Created lazily on the first call below, not eagerly here — the argument
  // to useRef(...) would otherwise be evaluated (and discarded) every render.
  const nameQueueRef = React.useRef<ReturnType<typeof createTaskQueue> | null>(
    null
  );

  /**
   * The synced kind's claim on a request (sync spec §9, "Claims"): written
   * through the store as the name is, read from the document. The local kind
   * takes none and requests at once.
   */
  const claimName = React.useCallback(
    (
      nodeId: string,
      source: NameSourceResult,
      signal: AbortSignal
    ): Promise<boolean> => {
      const { sync } = storage;
      if (sync === null) {
        return Promise.resolve(true);
      }
      return takeSyncClaim({
        key: fingerprintText(nameSourceKey(source)),
        deviceId: storage.deviceId(),
        status: sync.$status,
        read: () => canvasDoc.dataValue(nodeId, "nameClaim"),
        write: (claim: SyncClaim) => {
          reactFlow.setNodes((currentNodes) =>
            currentNodes.map((node) =>
              node.id === nodeId &&
              isNameEligible(node, writerStatus, editingRef.current)
                ? { ...node, data: { ...node.data, nameClaim: claim } }
                : node
            )
          );
        },
        signal,
      });
    },
    [canvasDoc, reactFlow, storage, writerStatus]
  );

  const requestName = React.useCallback(
    async (
      nodeId: string,
      source: NameSourceResult,
      currentAdapter: NameAdapter,
      initial?: NameRoute
    ): Promise<void> => {
      if (inFlight.current.has(nodeId)) {
        return;
      }
      // File names are local. A blocked model should neither read pixels nor
      // claim this input on behalf of another device that could name it.
      const route = () =>
        "fileName" in source
          ? undefined
          : currentAdapter.route?.("text" in source ? "text" : "image");
      const sameRoute = () => {
        const current = route();
        return (
          adapterRef.current === currentAdapter &&
          !current?.reason &&
          current?.modelRef === initial?.modelRef &&
          current?.mock === initial?.mock
        );
      };
      if (!sameRoute()) {
        return;
      }
      const currentNode = reactFlow.getNode(nodeId);
      if (!isNameEligible(currentNode, writerStatus, editingRef.current)) {
        return;
      }
      const finish = preparation?.begin("node naming");
      if (finish === null) {
        previousSources.current.set(nodeId, null);
        return;
      }

      inFlight.current.add(nodeId);
      const controller = new AbortController();
      controllers.current.set(nodeId, controller);

      try {
        if (nameQueueRef.current === null) {
          nameQueueRef.current = createTaskQueue(NAME_REQUEST_CONCURRENCY);
        }
        const nameQueue = nameQueueRef.current;
        const usedNames = usedCanvasNames(reactFlow.getNodes());
        const kind =
          registry.definitions.get(currentNode.type ?? "")?.title ??
          currentNode.type ??
          "";
        // A queued task can sit behind NAME_REQUEST_CONCURRENCY other
        // requests for real seconds. Re-checked right before dispatch so a
        // node made ineligible while queued (edited, removed, aborted) never
        // burns a billed adapter call it will only discard afterward.
        const stillEligibleForDispatch = (): boolean =>
          !controller.signal.aborted &&
          sameRoute() &&
          isNameEligible(
            reactFlow.getNode(nodeId),
            writerStatus,
            editingRef.current
          );

        let generated: string | null;
        if ("fileName" in source) {
          const localName = fileNameToNodeName(source.fileName);
          if (localName === null) {
            return;
          }
          generated = localName;
        } else if ("text" in source) {
          if (source.text.trim() === "") {
            return;
          }
          if (!(await claimName(nodeId, source, controller.signal))) {
            return;
          }
          generated = await nameQueue.run<string | null>(() =>
            stillEligibleForDispatch()
              ? currentAdapter(
                  { kind, text: source.text, usedNames },
                  controller.signal
                )
              : Promise.resolve(null)
          );
        } else {
          if (isVisionNamingSkipped(nodeId)) {
            return;
          }
          const blob = await getMedia(source.imageAssetId);
          if (!blob || controller.signal.aborted) {
            return;
          }
          const imageDataUrl = await nameImageDataUrl(blob);
          if (controller.signal.aborted || !sameRoute()) {
            return;
          }
          if (!(await claimName(nodeId, source, controller.signal))) {
            return;
          }
          generated = await nameQueue.run<string | null>(() =>
            stillEligibleForDispatch()
              ? currentAdapter(
                  { kind, imageDataUrl, usedNames },
                  controller.signal
                )
              : Promise.resolve(null)
          );
        }

        if (
          generated === null ||
          controller.signal.aborted ||
          adapterRef.current !== currentAdapter ||
          !isNameEligible(
            reactFlow.getNode(nodeId),
            writerStatus,
            editingRef.current
          )
        ) {
          return;
        }
        const normalized = generated.trim();
        if (normalized === "") {
          return;
        }
        reactFlow.setNodes((currentNodes) =>
          currentNodes.map((node) =>
            node.id === nodeId &&
            isNameEligible(node, writerStatus, editingRef.current)
              ? {
                  ...node,
                  data: { ...node.data, name: normalized, nameCleared: false },
                }
              : node
          )
        );
        markNameArrived(nodeId);
      } catch {
        // Naming is an enhancement; a failed request leaves the sparkle retryable.
      } finally {
        inFlight.current.delete(nodeId);
        controllers.current.delete(nodeId);
        finish?.();
      }
    },
    [claimName, getMedia, preparation, reactFlow, registry, writerStatus]
  );

  const scheduleRequest = React.useCallback(
    (node: AutoNameNode, source: NameSourceResult) => {
      const existing = pendingTimers.current.get(node.id);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      pendingTimers.current.delete(node.id);
      // The edit authorizes this route and mode, even when dispatch is delayed.
      const currentAdapter = adapterRef.current;
      if (!currentAdapter) {
        return;
      }
      const initial =
        "fileName" in source
          ? undefined
          : currentAdapter.route?.("text" in source ? "text" : "image");
      if (initial?.reason) {
        return;
      }
      const delay = isDebouncedMediaNode(node) ? 800 : 0;
      const timer = setTimeout(() => {
        pendingTimers.current.delete(node.id);
        requestName(node.id, source, currentAdapter, initial).catch(
          () => undefined
        );
      }, delay);
      pendingTimers.current.set(node.id, timer);
    },
    [requestName]
  );

  React.useEffect(() => {
    // Each edit authorizes only this projection. An empty wire or unchanged
    // prompt must not authorize a later version arriving through Note History.
    inputWatcher.current?.projectNotes(nodes);
    const authored = localInputs.current;
    localInputs.current = new Set();
    if (workBlocked) {
      return;
    }
    const seen = new Set<string>();
    for (const node of nodes) {
      seen.add(node.id);
      const definition = node.type
        ? registry.definitions.get(node.type)
        : undefined;
      const source =
        definition?.nameSource?.(
          { id: node.id, data: node.data },
          { nodes, edges, runs, completions }
        ) ?? null;
      const nextKey = sourceKey(source);
      const previousKey = previousSources.current.get(node.id);
      previousSources.current.set(node.id, nextKey);

      if (nextKey === null) {
        const pending = pendingTimers.current.get(node.id);
        if (pending !== undefined) {
          clearTimeout(pending);
          pendingTimers.current.delete(node.id);
        }
        continue;
      }
      if (!adapter || previousKey === undefined || previousKey === nextKey) {
        continue;
      }
      if (source === null) {
        continue;
      }
      // A claim elects one device. It does not authorize an observer to
      // spend on a graph edit. A synced prompt, Note or uploaded image needs
      // a fresh local edit, including after attach, restore or late hydration.
      if (
        storage.sync !== null &&
        (isDebouncedMediaNode(node) ||
          getNodeKind(node) === "textEditor" ||
          "imageAssetId" in source) &&
        !authored.has(node.id)
      ) {
        continue;
      }
      if (previousKey === null) {
        scheduleRequest(node, source);
      } else if (
        isDebouncedMediaNode(node) &&
        pendingTimers.current.has(node.id)
      ) {
        scheduleRequest(node, source);
      }
    }
    for (const [nodeId, timer] of pendingTimers.current) {
      if (!seen.has(nodeId)) {
        clearTimeout(timer);
        pendingTimers.current.delete(nodeId);
      }
    }
  }, [
    adapter,
    completions,
    edges,
    nodes,
    registry,
    runs,
    scheduleRequest,
    storage.sync,
    workBlocked,
  ]);

  React.useEffect(
    () => () => {
      for (const timer of pendingTimers.current.values()) {
        clearTimeout(timer);
      }
      pendingTimers.current.clear();
      for (const controller of controllers.current.values()) {
        controller.abort();
      }
      controllers.current.clear();
      inFlight.current.clear();
    },
    []
  );
}
