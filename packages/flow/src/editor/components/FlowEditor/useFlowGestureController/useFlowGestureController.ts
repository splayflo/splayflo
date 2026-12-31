import {
  type Connection,
  type Edge,
  useReactFlow,
  useStoreApi,
  type XYPosition,
} from "@xyflow/react";
import { getHandlePosition, oppositePosition } from "@xyflow/system";
import * as React from "react";
import { flushSync } from "react-dom";
import type {
  FlowGestureController,
  FlowGestureHandle,
  FlowPresentation,
} from "./types";

type Options = {
  presentation: FlowPresentation | undefined;
  onController: FlowPresentation["onController"] | undefined;
  ready: boolean;
  canPresent: () => boolean;
  canConnect: (connection: Connection) => boolean;
  resetCancellation: () => void;
  onCancel: () => void;
  readCandidate: () => FlowGestureHandle | null;
  sampleCandidate: () => FlowGestureHandle | null;
  restPositionOf: (nodeId: string) => XYPosition | undefined;
  atRest: () => boolean;
  commit: (connection: Connection, isCurrent: () => boolean) => Edge | null;
};

const pair = (from: FlowGestureHandle, to: FlowGestureHandle): Connection => ({
  source: from.nodeId,
  sourceHandle: from.handleId,
  target: to.nodeId,
  targetHandle: to.handleId,
});

const isFinitePoint = ({ x, y }: XYPosition) =>
  Number.isFinite(x) && Number.isFinite(y);

/** Uses the connection state shared by native XYFlow drags and both socket engines. */
export function useFlowGestureController(options: Options) {
  const flow = useReactFlow();
  const store = useStoreApi();
  const latest = React.useRef(options);
  latest.current = options;
  const { onController } = options;

  React.useEffect(() => {
    if (!(options.ready && onController)) {
      return;
    }
    type Attempt = {
      id: symbol;
      from: FlowGestureHandle;
      nativeSource: NonNullable<
        ReturnType<typeof store.getState>["connection"]["fromHandle"]
      >;
      releasing: boolean;
    };
    let attempt: Attempt | null = null;
    let disposed = false;
    let stopCamera: (() => void) | null = null;
    let layout: symbol | null = null;
    const listeners = new Set<(cameraZoom?: number) => void>();
    const publish = (cameraZoom?: number) => {
      for (const listener of listeners) {
        listener(cameraZoom);
      }
    };
    const live = () => !disposed && latest.current.canPresent();
    const owns = (gesture: Attempt) =>
      live() &&
      attempt === gesture &&
      store.getState().connection.fromHandle === gesture.nativeSource;

    const stop = (gesture: Attempt, committed = false) => {
      if (attempt !== gesture) {
        return;
      }
      attempt = null;
      if (!committed) {
        latest.current.onCancel();
      }
      if (store.getState().connection.fromHandle === gesture.nativeSource) {
        store.getState().cancelConnection();
      }
    };

    const cancelCamera = () => {
      if (stopCamera) {
        const interrupt = stopCamera;
        stopCamera = null;
        interrupt();
        // XYFlow's native d3 transition resolves only on completion. A
        // duration-free transform interrupts it at the current viewport.
        flow.setViewport(flow.getViewport());
      }
    };

    const restOrigin = (nodeId: string) => {
      const node = flow.getInternalNode(nodeId);
      if (!node) {
        return null;
      }
      const rest = latest.current.restPositionOf(nodeId) ?? node.position;
      const absolute = node.internals.positionAbsolute;
      return {
        x: absolute.x + rest.x - node.position.x,
        y: absolute.y + rest.y - node.position.y,
      };
    };

    const controller: FlowGestureController = {
      pointFor: ({ nodeId, handleId }) => {
        const node = flow.getInternalNode(nodeId);
        const bounds = node?.internals.handleBounds;
        const handle = [
          ...(bounds?.source ?? []),
          ...(bounds?.target ?? []),
        ].find((entry) => entry.id === handleId);
        const origin = restOrigin(nodeId);
        return origin && handle
          ? {
              x: origin.x + handle.x + handle.width / 2,
              y: origin.y + handle.y + handle.height / 2,
            }
          : null;
      },
      clientPointFor: (handle) => {
        const point = controller.pointFor(handle);
        return point ? controller.pointToClient(point) : null;
      },
      pointToClient: (point) => flow.flowToScreenPosition(point),
      pointFromClient: (point) => flow.screenToFlowPosition(point),
      geometry: () => {
        const state = store.getState();
        const cards = [...state.nodeLookup.values()].flatMap((node) => {
          const origin = restOrigin(node.id);
          const { width, height } = node.measured;
          return origin && width && height
            ? [{ nodeId: node.id, bounds: { ...origin, width, height } }]
            : [];
        });
        const ports = latest.current.presentation?.connections ?? [];
        const measuredPort = (nodeId: string, handleId: string | null) =>
          handleId !== null &&
          controller.pointFor({ nodeId, handleId }) !== null;
        const manipulating =
          state.connection.inProgress ||
          state.nodes.some((node) => node.dragging || node.resizing);
        return {
          cards,
          stage: { width: state.width, height: state.height },
          viewport: flow.getViewport(),
          manipulating,
          settled:
            live() &&
            layout === null &&
            state.nodesInitialized &&
            state.width > 0 &&
            state.height > 0 &&
            cards.length === state.nodes.length &&
            !manipulating &&
            latest.current.atRest() &&
            ports.every(
              (entry) =>
                measuredPort(entry.source, entry.sourceHandle) &&
                measuredPort(entry.target, entry.targetHandle)
            ),
        };
      },
      observe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      hasConnection: (from, to) =>
        store
          .getState()
          .edges.some(
            (edge) =>
              edge.source === from.nodeId &&
              edge.sourceHandle === from.handleId &&
              edge.target === to.nodeId &&
              edge.targetHandle === to.handleId
          ),
      canConnect: (from, to) =>
        live() && latest.current.canConnect(pair(from, to)),
      beginGesture: ({ nodeId, handleId }) => {
        const allowed = latest.current.presentation?.connections.some(
          (entry) => entry.source === nodeId && entry.sourceHandle === handleId
        );
        const node = flow.getInternalNode(nodeId);
        const handle = node?.internals.handleBounds?.source?.find(
          (entry) => entry.id === handleId
        );
        if (
          !(live() && allowed && node && handle) ||
          layout ||
          attempt ||
          store.getState().connection.inProgress
        ) {
          return null;
        }
        cancelCamera();
        const from = getHandlePosition(node, handle, handle.position, true);
        const viewport = flow.getViewport();
        const pointer = {
          x: from.x * viewport.zoom + viewport.x,
          y: from.y * viewport.zoom + viewport.y,
        };
        latest.current.resetCancellation();
        const id = Symbol("presentation gesture");
        const nativeSource = {
          ...handle,
          nodeId,
          type: "source",
        } satisfies Attempt["nativeSource"];
        attempt = {
          id,
          from: { nodeId, handleId },
          nativeSource,
          releasing: false,
        };
        store.getState().updateConnection({
          inProgress: true,
          isValid: null,
          from,
          fromHandle: nativeSource,
          fromPosition: handle.position,
          fromNode: node,
          to: pointer,
          toHandle: null,
          toPosition: oppositePosition[handle.position],
          toNode: null,
          pointer,
        });
        return id;
      },
      moveGesture: (id, point) => {
        const connection = store.getState().connection;
        if (
          !(
            attempt?.id === id &&
            owns(attempt) &&
            !attempt.releasing &&
            connection.inProgress &&
            isFinitePoint(point)
          )
        ) {
          return;
        }
        const viewport = flow.getViewport();
        const pointer = {
          x: point.x * viewport.zoom + viewport.x,
          y: point.y * viewport.zoom + viewport.y,
        };
        store
          .getState()
          .updateConnection({ ...connection, to: pointer, pointer });
      },
      candidateFor: (id) => {
        const candidate = latest.current.readCandidate();
        return attempt?.id === id &&
          owns(attempt) &&
          candidate &&
          controller.canConnect(attempt.from, candidate)
          ? { ...candidate }
          : null;
      },
      releaseGesture: async (id, expected, isCurrent) => {
        const gesture = attempt;
        if (!(gesture?.id === id && owns(gesture) && !gesture.releasing)) {
          return { status: "canceled" };
        }
        gesture.releasing = true;
        const required = expected && { ...expected };
        const active = () => owns(gesture) && isCurrent?.() !== false;
        // Give cancellation/hand-off a chance to invalidate the submitted
        // release. Before sampling, drain earlier XYFlow edge updates so an
        // input filled in the same event is already occupied at the boundary.
        await Promise.resolve();
        if (!active()) {
          stop(gesture);
          return { status: "canceled" };
        }
        flushSync(() => flow.setEdges((edges) => edges));
        if (!active()) {
          stop(gesture);
          return { status: "canceled" };
        }
        const candidate = latest.current.sampleCandidate();
        if (!active()) {
          stop(gesture);
          return { status: "canceled" };
        }
        if (!(candidate && controller.canConnect(gesture.from, candidate))) {
          stop(gesture);
          return { status: "missed" };
        }
        if (
          required &&
          (required.nodeId !== candidate.nodeId ||
            required.handleId !== candidate.handleId)
        ) {
          stop(gesture);
          return { status: "mismatched" };
        }
        const edge = latest.current.commit(
          pair(gesture.from, candidate),
          active
        );
        const canceled = !active();
        stop(gesture, edge !== null);
        return edge
          ? { status: "committed", edge }
          : { status: canceled ? "canceled" : "missed" };
      },
      cancelGesture: (id) => {
        if (attempt?.id === id) {
          stop(attempt);
        }
      },
      setViewport: async (viewport, transition) => {
        const options =
          typeof transition === "number"
            ? { duration: transition }
            : transition;
        const { duration } = options ?? {};
        const { minZoom, maxZoom, connection } = store.getState();
        if (
          !live() ||
          connection.inProgress ||
          !isFinitePoint(viewport) ||
          !Number.isFinite(viewport.zoom) ||
          viewport.zoom < minZoom ||
          viewport.zoom > maxZoom ||
          (duration !== undefined &&
            (!Number.isFinite(duration) || duration < 0))
        ) {
          return false;
        }
        cancelCamera();
        if (!duration) {
          return flow.setViewport(viewport);
        }
        const interruption = Promise.withResolvers<boolean>();
        const interrupt = () => interruption.resolve(false);
        stopCamera = interrupt;
        const finished = await Promise.race([
          flow.setViewport(viewport, options),
          interruption.promise,
        ]);
        if (stopCamera === interrupt) {
          stopCamera = null;
        }
        return finished && live();
      },
      interruptViewport: cancelCamera,
      applyLayout: async (positions) => {
        const entries = Object.entries(positions);
        const allPositions = new Map(
          entries.map(([id, point]) => [id, { ...point }])
        );
        const valid = () => {
          const nodes = store.getState().nodes;
          return (
            live() &&
            nodes.length > 0 &&
            allPositions.size === nodes.length &&
            nodes.every(({ id, parentId }) => {
              const point = allPositions.get(id);
              return !parentId && point !== undefined && isFinitePoint(point);
            })
          );
        };
        if (!valid()) {
          return false;
        }
        if (attempt) {
          stop(attempt);
        }
        cancelCamera();
        const id = Symbol("presentation layout");
        layout = id;
        const current = () => layout === id && valid();
        while (current() && !latest.current.atRest()) {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve())
          );
        }
        // Apply after the spring's final queued position update, preserving
        // node identity, contents, and all already committed edges.
        await Promise.resolve();
        if (!current()) {
          if (layout === id) {
            layout = null;
            publish();
          }
          return false;
        }
        flushSync(() =>
          flow.setNodes((nodes) =>
            current()
              ? nodes.map((node) => {
                  const position = allPositions.get(node.id);
                  return position ? { ...node, position } : node;
                })
              : nodes
          )
        );
        const applied =
          current() &&
          store.getState().nodes.every((node) => {
            const target = allPositions.get(node.id);
            return (
              target?.x === node.position.x && target?.y === node.position.y
            );
          });
        if (layout === id) {
          layout = null;
          publish();
        }
        return applied;
      },
      // Compatibility for the original socket spike.
      subscribe: (listener) =>
        store.subscribe((state) => listener(state.connection.inProgress)),
      begin: (handle) => controller.beginGesture(handle) !== null,
      move: (point) => {
        if (attempt) {
          controller.moveGesture(attempt.id, point);
        }
      },
      end: () => {
        if (attempt) {
          const { id } = attempt;
          controller
            .releaseGesture(id)
            .catch(() => controller.cancelGesture(id));
        }
      },
      cancel: () => {
        if (attempt) {
          stop(attempt);
        } else if (live()) {
          store.getState().cancelConnection();
        }
      },
      fit: () =>
        live() && !attempt
          ? flow.fitView({ padding: 0.14, maxZoom: 1 })
          : Promise.resolve(false),
      inspect: () =>
        structuredClone({
          nodes: flow.getNodes(),
          edges: flow.getEdges(),
          viewport: flow.getViewport(),
          dragging: store.getState().connection.inProgress,
        }),
    };
    const unsubscribe = store.subscribe((state, previous) => {
      // XYFlow publishes its pan/zoom transform separately from its node
      // measurement updates. A camera flight shouldn't remeasure every card.
      const cameraOnly =
        state.transform !== previous.transform &&
        state.width === previous.width &&
        state.height === previous.height &&
        state.nodes === previous.nodes &&
        state.nodeLookup === previous.nodeLookup &&
        state.nodesInitialized === previous.nodesInitialized &&
        state.connection === previous.connection;
      publish(cameraOnly ? state.transform[2] : undefined);
    });
    onController(controller);
    return () => {
      disposed = true;
      unsubscribe();
      listeners.clear();
      if (attempt) {
        stop(attempt);
      }
      cancelCamera();
      onController(null);
    };
  }, [flow, onController, options.ready, store]);
}
