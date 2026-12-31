import {
  $groupWireDrag,
  $groupWireProximity,
  type GroupWireConnection,
  type GroupWireEnd,
} from "@splayflo/uikit";
import { useReactFlow, useStoreApi } from "@xyflow/react";
import { calcAutoPan } from "@xyflow/system";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { GroupWireDropContext } from "@/editor/GroupWireDropContext";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import { appendGroupEdges } from "@/utils/appendGroupEdges/appendGroupEdges";
import { frameGroupMembers } from "@/utils/frameGroupMembers/frameGroupMembers";
import { getNodeKind } from "@/utils/getNodeKind";
import { planGroupConnection } from "@/utils/planGroupConnection/planGroupConnection";
import { prepareConnectionGraph } from "@/utils/prepareConnectionGraph";
import { selectionGroupMembers } from "@/utils/selectionGroupMembers/selectionGroupMembers";

type Session = {
  pointerId: number;
  start: { x: number; y: number };
  pointer: { x: number; y: number };
  element: HTMLElement;
  started: boolean;
  memberIds: readonly string[];
  raf: number;
  cleanup: () => void;
};

/**
 * The drag behind a group socket. One hook serves the temporary group
 * (`originNodeId` null) and a frame (its id).
 *
 * Every callback here keeps one identity for the hook's whole life and reads
 * live values (the input, the store API, `setEdges`, the registry, the writer
 * status) through `env`. React calls a ref callback with null whenever its
 * identity changes, and `socketRef(null)` cancels the drag; the switch to
 * `active` at the start of a drag is a re-render, so an unstable identity
 * would cancel every drag at once.
 *
 * The press takes pointer capture at once, so a quick flick cannot leave the
 * seat before the first move; the drag only begins, and the store is only
 * written, after React Flow's `connectionDragThreshold`. After that each
 * `pointermove` writes the pointer synchronously: a write deferred to an
 * animation frame would land after gravity's tick and keep gravity one step
 * behind. The frame loop is only for auto-pan. Move, up and cancel listen on
 * `window`, because the socket can leave the page mid-drag while its host
 * stays mounted. The end runs at most once.
 *
 * The release applies the connections the preview last drew
 * (`$groupWireProximity`), or passes an unsnapped drop to the editor.
 */
export function useGroupWireDrag(input: {
  originNodeId: string | null;
  origin: { x: number; y: number };
}): {
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  socketRef: (element: HTMLElement | null) => void;
  active: boolean;
} {
  const storeApi = useStoreApi();
  const { getNodes, getEdges, setNodes, setEdges } = useReactFlow();
  const registry = useFlowRegistry();
  const writerStatus = useCanvasWriterStatus();
  const onDrop = React.useContext(GroupWireDropContext);
  const history = useCanvasHistory();
  const [active, setActive] = React.useState(false);
  const session = React.useRef<Session | null>(null);
  const env = React.useRef({
    input,
    storeApi,
    getNodes,
    getEdges,
    setNodes,
    setEdges,
    registry,
    writerStatus,
    onDrop,
    record: history.record,
  });
  env.current = {
    input,
    storeApi,
    getNodes,
    getEdges,
    setNodes,
    setEdges,
    registry,
    writerStatus,
    onDrop,
    record: history.record,
  };

  const end = React.useCallback((release?: PointerEvent) => {
    const current = session.current;
    if (current === null) {
      return;
    }
    session.current = null;
    const proximity = $groupWireProximity.get();
    current.cleanup();
    cancelAnimationFrame(current.raf);
    if (current.element.hasPointerCapture(current.pointerId)) {
      current.element.releasePointerCapture(current.pointerId);
    }
    if (release && current.started && proximity?.snapped) {
      const {
        storeApi: api,
        getNodes: nodes,
        getEdges: edges,
        setNodes: setNodesNow,
        setEdges: set,
        registry: reg,
        record,
      } = env.current;
      const live = new Set(api.getState().nodeLookup.keys());
      const before = { nodes: nodes(), edges: edges() };
      const next = prepareConnectionGraph(
        before,
        {
          ...before,
          edges: appendGroupEdges(
            before.edges,
            proximity.connections,
            reg.singleInputHandles,
            live
          ),
        },
        reg.prepareConnectionGraph
      );
      record(
        "Connect group",
        () => {
          if (next.nodes !== before.nodes) {
            setNodesNow(next.nodes);
          }
          set(next.edges);
        },
        { scope: STRUCTURE_SCOPE }
      );
    } else if (release && current.started) {
      env.current.onDrop?.(
        { x: release.clientX, y: release.clientY },
        current.memberIds
      );
    }
    if (current.started) {
      $groupWireDrag.set(null);
      setActive(false);
    }
  }, []);

  const begin = React.useCallback((current: Session) => {
    const { input: live, storeApi: api, registry: reg } = env.current;
    const state = api.getState();
    const importing = $flowMediaImports.get();
    const members =
      live.originNodeId === null
        ? selectionGroupMembers(
            state.nodeLookup.values(),
            reg.definitions,
            importing
          )
        : frameGroupMembers(
            state.nodeLookup.values(),
            live.originNodeId,
            reg.definitions,
            importing
          );
    const edges = state.edges;
    const plans = new Map<string, readonly GroupWireConnection[]>();
    const planFor = (target: GroupWireEnd) => {
      const key = `${target.nodeId}:${target.handleId}`;
      const known = plans.get(key);
      if (known) {
        return known;
      }
      const plan = planGroupConnection({
        members,
        target: {
          nodeId: target.nodeId,
          kind: getNodeKind(state.nodeLookup.get(target.nodeId)),
          handleId: target.handleId,
        },
        edges,
        registry: reg,
      });
      plans.set(key, plan);
      return plan;
    };
    current.started = true;
    current.memberIds = members.map(({ id }) => id);
    $groupWireDrag.set({
      originNodeId: live.originNodeId,
      origin: live.origin,
      pointer: current.pointer,
      isValidTarget: (target) => planFor(target).length > 0,
      planFor,
    });
    setActive(true);
  }, []);

  const autoPan = React.useCallback(() => {
    const current = session.current;
    if (current === null || !current.started) {
      return;
    }
    const state = env.current.storeApi.getState();
    const bounds = state.domNode?.getBoundingClientRect();
    if (state.autoPanOnConnect && bounds) {
      const [x, y] = calcAutoPan(
        {
          x: current.pointer.x - bounds.left,
          y: current.pointer.y - bounds.top,
        },
        { width: bounds.width, height: bounds.height },
        state.autoPanSpeed
      );
      if (x !== 0 || y !== 0) {
        state.panBy({ x, y });
      }
    }
    current.raf = requestAnimationFrame(autoPan);
  }, []);

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const state = env.current.storeApi.getState();
      if (
        env.current.writerStatus !== "owner" ||
        event.button !== 0 ||
        !event.isPrimary ||
        state.connection.inProgress ||
        state.userSelectionActive ||
        $groupWireDrag.get() !== null ||
        session.current !== null
      ) {
        return;
      }
      const element = event.currentTarget;
      element.setPointerCapture(event.pointerId);
      const pointerId = event.pointerId;

      const onMove = (move: PointerEvent) => {
        const current = session.current;
        if (current === null || move.pointerId !== pointerId) {
          return;
        }
        current.pointer = { x: move.clientX, y: move.clientY };
        if (!current.started) {
          const moved = Math.hypot(
            move.clientX - current.start.x,
            move.clientY - current.start.y
          );
          if (
            moved <= env.current.storeApi.getState().connectionDragThreshold
          ) {
            return;
          }
          begin(current);
          current.raf = requestAnimationFrame(autoPan);
          return;
        }
        const drag = $groupWireDrag.get();
        if (drag) {
          $groupWireDrag.set({ ...drag, pointer: current.pointer });
        }
      };
      const onUp = (up: PointerEvent) => {
        if (up.pointerId === pointerId) {
          end(up);
        }
      };
      const onCancel = (cancel: PointerEvent) => {
        if (cancel.pointerId === pointerId) {
          end();
        }
      };
      const onLost = () => {
        end();
      };
      const onKey = (key: KeyboardEvent) => {
        if (!session.current?.started) {
          return;
        }
        if (key.key === "Escape" || key.key === "Enter" || key.key === " ") {
          key.preventDefault();
          key.stopPropagation();
        }
        if (key.key === "Escape") {
          end();
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("keydown", onKey, true);
      element.addEventListener("lostpointercapture", onLost);

      session.current = {
        pointerId,
        start: { x: event.clientX, y: event.clientY },
        pointer: { x: event.clientX, y: event.clientY },
        element,
        started: false,
        memberIds: [],
        raf: 0,
        cleanup: () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
          window.removeEventListener("keydown", onKey, true);
          element.removeEventListener("lostpointercapture", onLost);
        },
      };
    },
    [autoPan, begin, end]
  );

  const socketRef = React.useCallback(
    (element: HTMLElement | null) => {
      if (element === null) {
        end();
      }
    },
    [end]
  );

  React.useEffect(() => () => end(), [end]);

  return { onPointerDown, socketRef, active };
}
