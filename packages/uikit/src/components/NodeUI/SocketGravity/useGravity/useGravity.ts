import { useStore as useNanoStore } from "@nanostores/react";
import type { Node as RFNode } from "@xyflow/react";
import { useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import type React from "react";
import { useCallback, useEffect, useRef } from "react";
import { chooseSocketZone } from "@/components/NodeUI/SocketGravity/SocketZones/chooseSocketZone";
import { finishSocketZone } from "@/components/NodeUI/SocketGravity/SocketZones/finishSocketZone";
import {
  $socketZoneActive,
  $socketZoneGesture,
} from "@/components/NodeUI/SocketGravity/SocketZones/state";
import { computePull } from "@/components/NodeUI/utils/computePull";
import { $gravitySnap } from "@/stores/gravitySnap";
import { $groupWireDrag, $groupWireDragActive } from "@/stores/groupWireDrag";
import {
  $groupWireProximity,
  type GroupWireProximity,
} from "@/stores/groupWireProximity";
import type { GroupWireConnection } from "@/stores/groupWireTypes";
import type {
  GravityParams,
  IsValidGravityTarget,
  SnapCandidate,
  Vec2,
} from "../SocketGravity.types";
import { computeDrift } from "../utils/computeDrift";
import { computeHold } from "../utils/computeHold";
import { findNearestSocket } from "../utils/findNearestSocket";
import { isSnapped } from "../utils/isSnapped";

export type { SnapCandidate } from "../SocketGravity.types";

type TargetHandle = {
  nodeId: string;
  handleId: string;
  /** Absolute flow position of the handle center, at rest (home). */
  home: Vec2;
};

type Args<T extends RFNode> = {
  zones?: boolean;
  /** Programmatic attempts can replace one another in the same render. */
  presentation?: boolean;
  canceled?: React.RefObject<boolean>;
  params: GravityParams;
  setNodes: (updater: (nodes: T[]) => T[]) => void;
  /**
   * Optional validity gate: only handles this returns `true` for drift toward
   * the drag. Omit to make every handle on the compatible side eligible.
   */
  isValidTarget?: IsValidGravityTarget;
  /** Node ids an undo or redo just wrote; their springs are dropped. */
  restoredIds?: () => ReadonlySet<string>;
  /** The nodes the spring holds away from home, reported when the set changes. */
  onHeldChange?: (ids: ReadonlySet<string>) => void;
};

/** Velocity damping per frame (prototype: n.v *= 0.6). */
const DAMPING = 0.6;
/**
 * The spring a node glides home on once the drag ends. Softer than the drag
 * spring: from a socket caught 25 units out it settles in about 19 frames
 * (~0.3 s at 60 Hz) without overshoot, where the drag spring took 8 and
 * overshot, which read as the node jumping the moment a wire connected. At
 * `DAMPING` 0.6 it stays under the critical 0.085, so it never oscillates.
 */
const RELEASE_STIFFNESS = 0.08;
/**
 * A node a caught socket let go of glides on `RELEASE_STIFFNESS` until it is
 * this close to where it is heading, then the drag spring takes over again.
 * Letting go moves the node's goal by up to `maxTravel` in one frame, and the
 * drag spring closed that gap at up to 8.6 units a frame, which read as a
 * jump; within a unit of the goal the stiffer spring has nothing left to snap.
 */
const GLIDE_DONE = 1;
/**
 * The share of a fresh catch's gap to the cursor left after each frame. The
 * caught socket moves with the cursor from the catch on, and this closes the
 * few units it still had to go: under `SETTLE_EPS` in 7 frames from a catch
 * at the editor's snap distance, with no lag behind a moving cursor.
 */
const CATCH_CLOSE = 0.5;
/** Below this offset+velocity magnitude the spring is settled. */
const SETTLE_EPS = 0.08;
/** Stable empty set: the fallback when no `restoredIds` option is passed. */
const EMPTY_IDS: ReadonlySet<string> = new Set();

type Spring = { off: Vec2; vel: Vec2 };

/**
 * Socket gravity on a real React Flow canvas — a faithful port of the canvas
 * prototype's physics onto real React Flow nodes/edges. A requestAnimationFrame
 * loop springs the nearest eligible target node toward the cursor so its input
 * handle reaches the wire head. React Flow owns the edges and validity.
 *
 * A socket that reaches the cursor is caught: from then on it is the only
 * target and moves with the cursor frame for frame (`computeHold`): under it
 * near home, stretching behind it toward `maxTravel` further out, until the
 * cursor is `breakDistance` from its home and it tears off. Without the catch, the target was
 * re-picked every frame and the pull faded with distance, so a node leaned
 * toward the cursor, drifted back under a wire still attached to it, and swung
 * between two sockets on the same card.
 *
 * All math is in flow coordinates (handle homes, the connection pointer, and the
 * params), so the feel is identical at any zoom — no screen-pixel mixing.
 *
 * Two things keep it stable (the prototype's invariants):
 *  - Target handle homes are captured ONCE at drag start and never re-measured
 *    from the drifting node (re-measuring feeds drift back into its own input
 *    and the node oscillates).
 *  - The node position is a velocity spring toward `home + drift` with damping,
 *    giving the prototype's momentum instead of a stiff lerp.
 */
export function useGravity<T extends RFNode>({
  params,
  setNodes,
  isValidTarget,
  restoredIds,
  onHeldChange,
  zones = false,
  presentation = false,
  canceled,
}: Args<T>): {
  candidateRef: React.RefObject<SnapCandidate>;
  candidateAt: (point: Vec2, refresh?: boolean) => SnapCandidate;
  /** Processes the current pointer with the native engine for this attempt. */
  sampleCandidate: () => SnapCandidate;
  /**
   * The position a displaced node springs back to, or `undefined` when
   * gravity holds no active displacement for it. Computed from the live node
   * minus gravity's own last-written offset, so a shift by another writer is
   * reflected at once, before the next gravity frame notices it.
   */
  restPositionOf: (nodeId: string) => Vec2 | undefined;
} {
  const rf = useReactFlow();
  const storeApi = useStoreApi();
  const inProgress = useStore((s) => s.connection.inProgress);
  const presentationHandle = useStore((s) =>
    presentation ? s.connection.fromHandle : null
  );
  // A group drag (flow's `useGroupWireDrag`) is not a React Flow connection.
  // Subscribe to the boolean only: the drag atom rewrites the pointer every
  // frame, and a subscription to it would render the whole editor each frame
  // and restart `start()`, which re-reads homes from nodes gravity already
  // moved — the oscillation this hook exists to avoid.
  const groupActive = useNanoStore($groupWireDragActive);
  const active = inProgress || groupActive;
  const planRef = useRef<{
    key: string;
    connections: readonly GroupWireConnection[];
  } | null>(null);

  const paramsRef = useRef(params);
  paramsRef.current = params;

  const isValidTargetRef = useRef(isValidTarget);
  isValidTargetRef.current = isValidTarget;

  const restoredIdsRef = useRef(restoredIds);
  restoredIdsRef.current = restoredIds;

  const onHeldChangeRef = useRef(onHeldChange);
  onHeldChangeRef.current = onHeldChange;
  const reportedHeldRef = useRef<ReadonlySet<string>>(new Set());

  const springsRef = useRef<Record<string, Spring>>({});
  const homesRef = useRef<Record<string, Vec2>>({});
  /** The position gravity itself last wrote for a node. */
  const writtenRef = useRef<Record<string, Vec2>>({});
  const targetsRef = useRef<TargetHandle[]>([]);
  /** The socket that caught the cursor, held until the cursor breaks away. */
  const caughtRef = useRef<TargetHandle | null>(null);
  /** What is left of the caught socket's gap to the cursor at the catch. */
  const catchGapRef = useRef<Vec2>({ x: 0, y: 0 });
  /** Nodes gliding toward a goal that jumped (see `GLIDE_DONE`). */
  const glidingRef = useRef<Set<string>>(new Set());
  // Exposed so consumers can connect to the snap-ready handle on release
  // ("snap on release"), instead of relying on React Flow's mid-drag snap.
  const candidateRef = useRef<SnapCandidate>(null);
  const sampleRef = useRef<(() => SnapCandidate) | null>(null);
  const sampleCandidate = useCallback(() => sampleRef.current?.() ?? null, []);
  const gestureId = useRef(0);
  const candidateAt = useCallback(
    (point: Vec2, refresh = false): SnapCandidate => {
      if (!zones) {
        return candidateRef.current;
      }
      if (canceled?.current) {
        caughtRef.current = null;
        candidateRef.current = null;
        return null;
      }
      const conn = storeApi.getState().connection;
      if (refresh && conn.inProgress) {
        targetsRef.current = rf.getNodes().flatMap((node) => {
          if (node.id === conn.fromNode.id) {
            return [];
          }
          const internal = rf.getInternalNode(node.id);
          const handles =
            internal?.internals.handleBounds?.[
              conn.fromHandle.type === "source" ? "target" : "source"
            ];
          if (!(internal && handles)) {
            return [];
          }
          const home = internal.internals.positionAbsolute;
          return handles.flatMap((handle) =>
            handle.id
              ? [
                  {
                    nodeId: node.id,
                    handleId: handle.id,
                    home: {
                      x: home.x + handle.x + handle.width / 2,
                      y: home.y + handle.y + handle.height / 2,
                    },
                  },
                ]
              : []
          );
        });
      }
      const eligible = targetsRef.current.filter((target) => {
        if (!rf.getNode(target.nodeId)) {
          return false;
        }
        return (
          !(
            conn.inProgress &&
            conn.fromHandle.id &&
            isValidTargetRef.current
          ) ||
          isValidTargetRef.current(
            {
              nodeId: conn.fromNode.id,
              handleId: conn.fromHandle.id,
              isSource: conn.fromHandle.type === "source",
            },
            target
          )
        );
      });
      const target = chooseSocketZone(point, eligible, caughtRef.current);
      caughtRef.current = target;
      candidateRef.current = target
        ? { nodeId: target.nodeId, handleId: target.handleId }
        : null;
      const previous = $socketZoneGesture.get();
      if (
        previous?.id !== gestureId.current ||
        previous.phase !== "drag" ||
        previous.tip.x !== point.x ||
        previous.tip.y !== point.y ||
        previous.target?.nodeId !== target?.nodeId ||
        previous.target?.handleId !== target?.handleId ||
        previous.target?.home.x !== target?.home.x ||
        previous.target?.home.y !== target?.home.y
      ) {
        $socketZoneGesture.set({
          id: gestureId.current,
          tip: point,
          target,
          phase: "drag",
          from:
            conn.inProgress && conn.fromHandle.id
              ? {
                  nodeId: conn.fromNode.id,
                  handleId: conn.fromHandle.id,
                  isSource: conn.fromHandle.type === "source",
                }
              : undefined,
        });
      }
      return candidateRef.current;
    },
    [zones, rf, storeApi, canceled]
  );

  const reportHeld = useCallback((ids: ReadonlySet<string>) => {
    const last = reportedHeldRef.current;
    if (ids.size === last.size && [...ids].every((id) => last.has(id))) {
      return;
    }
    reportedHeldRef.current = ids;
    onHeldChangeRef.current?.(ids);
  }, []);

  // Only an unmount empties the report by itself: when a wire drag ends the
  // effect below re-runs while the spring still holds its card, and the
  // release loop keeps the report true until the card is home.
  useEffect(
    () => () => {
      reportHeld(new Set());
      $socketZoneActive.set(false);
      $socketZoneGesture.set(null);
    },
    [reportHeld]
  );

  useEffect(() => {
    let raf = 0;
    let releasing = false;

    const start = () => {
      gestureId.current += 1;
      const conn = storeApi.getState().connection;
      // A spring still active from a previous gesture's release keeps its
      // home and offset — resetting it to the node's current (mid-spring)
      // position would make the displacement permanent.
      const activeIds = new Set(
        Object.entries(springsRef.current)
          .filter(([, spring]) => spring.off.x !== 0 || spring.off.y !== 0)
          .map(([id]) => id)
      );
      const homes: Record<string, Vec2> = {};
      const springs: Record<string, Spring> = {};
      // `written` is only meaningful against the `home` it was computed
      // from, so the three are rebuilt together. A node whose home is
      // re-read here has no gravity write outstanding: keeping the previous
      // gesture's `written` would make the next `movedByOther` add a delta
      // the fresh home already includes, and the node would jump by exactly
      // the distance the user had dragged it.
      const written: Record<string, Vec2> = {};
      for (const n of rf.getNodes()) {
        const keep = activeIds.has(n.id);
        const keepHome = keep ? homesRef.current[n.id] : undefined;
        const keepSpring = keep ? springsRef.current[n.id] : undefined;
        const keepWritten = keep ? writtenRef.current[n.id] : undefined;
        homes[n.id] = keepHome ?? { x: n.position.x, y: n.position.y };
        springs[n.id] = keepSpring ?? {
          off: { x: 0, y: 0 },
          vel: { x: 0, y: 0 },
        };
        if (keepWritten !== undefined) {
          written[n.id] = keepWritten;
        }
      }
      homesRef.current = homes;
      springsRef.current = springs;
      writtenRef.current = written;

      // Capture eligible target handle homes once, from the at-rest layout.
      // Everything is in FLOW coordinates: handleBounds x/y are divided by zoom
      // upstream, and width/height come from offsetWidth/offsetHeight, which
      // ignore the CSS zoom transform — so all four are already flow units.
      const targets: TargetHandle[] = [];
      if (conn.inProgress) {
        const fromNodeId = conn.fromNode.id;
        const fromHandleId = conn.fromHandle.id;
        const fromIsSource = conn.fromHandle.type === "source";
        const isValid = isValidTargetRef.current;
        for (const n of rf.getNodes()) {
          if (n.id === fromNodeId) {
            continue;
          }
          const internal = rf.getInternalNode(n.id);
          const bounds = internal?.internals.handleBounds;
          const list = fromIsSource ? bounds?.target : bounds?.source;
          if (!(internal && list)) {
            continue;
          }
          const abs = internal.internals.positionAbsolute;
          for (const h of list) {
            if (!h.id) {
              continue;
            }
            if (
              !presentation &&
              isValid &&
              fromHandleId &&
              !isValid(
                {
                  nodeId: fromNodeId,
                  handleId: fromHandleId,
                  isSource: fromIsSource,
                },
                { nodeId: n.id, handleId: h.id }
              )
            ) {
              continue;
            }
            const home = homes[n.id] ?? n.position;
            const lastWritten = written[n.id] ?? n.position;
            targets.push({
              nodeId: n.id,
              handleId: h.id,
              home: {
                x:
                  abs.x +
                  h.x +
                  h.width / 2 -
                  (presentation ? lastWritten.x - home.x : 0),
                y:
                  abs.y +
                  h.y +
                  h.height / 2 -
                  (presentation ? lastWritten.y - home.y : 0),
              },
            });
          }
        }
      } else {
        const groupDrag = $groupWireDrag.get();
        if (groupDrag) {
          for (const n of rf.getNodes()) {
            const internal = rf.getInternalNode(n.id);
            const list = internal?.internals.handleBounds?.target;
            if (!(internal && list)) {
              continue;
            }
            const abs = internal.internals.positionAbsolute;
            for (const h of list) {
              if (
                !(
                  h.id &&
                  groupDrag.isValidTarget({ nodeId: n.id, handleId: h.id })
                )
              ) {
                continue;
              }
              targets.push({
                nodeId: n.id,
                handleId: h.id,
                home: {
                  x: abs.x + h.x + h.width / 2,
                  y: abs.y + h.y + h.height / 2,
                },
              });
            }
          }
        }
      }
      planRef.current = null;
      targetsRef.current = targets;
      caughtRef.current = null;
      // A node still gliding home from the last gesture keeps gliding.
      glidingRef.current = activeIds;
    };

    const tick = (scheduleNext = true) => {
      const conn = storeApi.getState().connection;
      const p = paramsRef.current;
      const springs = springsRef.current;
      const homes = homesRef.current;

      // Desired drift offset per node (0 unless it is the target).
      const desired: Record<string, Vec2> = {};

      const groupDrag = conn.inProgress ? null : $groupWireDrag.get();
      let toPos: Vec2 | null = null;
      if (!releasing && conn.inProgress && conn.pointer) {
        // Use `connection.pointer` (the raw cursor), NOT `connection.to`.
        // React Flow rewrites `to` onto a snapped handle's center the moment the
        // cursor is over/near a valid handle — and because gravity pulls that
        // handle under the cursor, `to` would lock to the handle, feed back into
        // the drift, and the wire would fight between cursor and handle. `pointer`
        // is always the true cursor, so the loop stays stable. It is in
        // container/screen pixels (pane-relative), so convert through the live
        // viewport transform to flow coords (zoom/pan independent).
        const vp = rf.getViewport();
        toPos = {
          x: (conn.pointer.x - vp.x) / vp.zoom,
          y: (conn.pointer.y - vp.y) / vp.zoom,
        };
      } else if (!releasing && groupDrag) {
        // Client pixels, converted with the live viewport every frame, so a
        // zoom or an auto-pan during the drag keeps the cursor in place.
        toPos = rf.screenToFlowPosition(groupDrag.pointer);
      }
      let proximity: GroupWireProximity | null = null;
      let caught: TargetHandle | null = toPos ? caughtRef.current : null;

      if (toPos && zones) {
        candidateAt(toPos);
        caught = caughtRef.current;
        if (groupDrag && caught) {
          const key = `${caught.nodeId}:${caught.handleId}`;
          if (planRef.current?.key !== key) {
            planRef.current = { key, connections: groupDrag.planFor(caught) };
          }
          proximity = {
            target: caught,
            distance: Math.hypot(
              toPos.x - caught.home.x,
              toPos.y - caught.home.y
            ),
            snapped: true,
            connections: planRef.current.connections,
          };
        }
      } else if (toPos) {
        const fromHandleId = conn.fromHandle?.id;
        const targets =
          presentation && conn.inProgress && fromHandleId
            ? targetsRef.current.filter(
                (target) =>
                  isValidTargetRef.current?.(
                    {
                      nodeId: conn.fromNode.id,
                      handleId: fromHandleId,
                      isSource: conn.fromHandle.type === "source",
                    },
                    target
                  ) !== false
              )
            : targetsRef.current;
        if (caught && presentation && !targets.includes(caught)) {
          glidingRef.current.add(caught.nodeId);
          caught = null;
        }
        if (
          caught &&
          Math.hypot(toPos.x - caught.home.x, toPos.y - caught.home.y) >
            p.breakDistance
        ) {
          glidingRef.current.add(caught.nodeId);
          caught = null;
        }

        let target: TargetHandle | undefined;
        let offset: Vec2 | undefined;
        if (caught) {
          target = caught;
          offset = computeHold(
            { x: toPos.x - caught.home.x, y: toPos.y - caught.home.y },
            p.maxTravel
          );
        } else {
          const { index, distance } = findNearestSocket(toPos, targets);
          const nearest = index >= 0 ? targets[index] : undefined;
          const pull = nearest
            ? computePull(distance, {
                radius: p.activationRadius,
                curve: p.pullCurve,
                isDragging: true,
                hoverStrength: 1,
              })
            : 0;
          if (nearest && pull > 0) {
            target = nearest;
            offset = computeDrift(
              { x: toPos.x - nearest.home.x, y: toPos.y - nearest.home.y },
              pull,
              p.maxTravel
            );
          }
        }

        if (target && offset) {
          desired[target.nodeId] = offset;

          // Catch against the target handle's *actual sprung* position.
          const spring = springs[target.nodeId];
          const live = spring ? spring.off : offset;
          const liveDistance = Math.hypot(
            toPos.x - (target.home.x + live.x),
            toPos.y - (target.home.y + live.y)
          );
          if (!caught && isSnapped(liveDistance, p.snapDistance)) {
            caught = target;
            // From this frame on the socket's goal is its hold on the cursor;
            // the gap it still has to close decays in the integration below.
            const hold = computeHold(
              { x: toPos.x - target.home.x, y: toPos.y - target.home.y },
              p.maxTravel
            );
            desired[target.nodeId] = hold;
            catchGapRef.current = { x: hold.x - live.x, y: hold.y - live.y };
            glidingRef.current.delete(target.nodeId);
          }
          if (groupDrag) {
            const key = `${target.nodeId}:${target.handleId}`;
            if (planRef.current?.key !== key) {
              planRef.current = {
                key,
                connections: groupDrag.planFor({
                  nodeId: target.nodeId,
                  handleId: target.handleId,
                }),
              };
            }
            proximity = {
              target: { nodeId: target.nodeId, handleId: target.handleId },
              distance: liveDistance,
              snapped: caught !== null,
              connections: planRef.current.connections,
            };
          }
        }
      }

      caughtRef.current = caught;
      // A group drag reports its catch through proximity; `candidateRef` is
      // the single-wire drag's.
      const nextCandidate =
        caught && !groupDrag
          ? { nodeId: caught.nodeId, handleId: caught.handleId }
          : null;
      candidateRef.current = nextCandidate;
      const previousCandidate = $gravitySnap.get();
      if (
        previousCandidate?.nodeId !== nextCandidate?.nodeId ||
        previousCandidate?.handleId !== nextCandidate?.handleId
      ) {
        $gravitySnap.set(nextCandidate);
      }

      if (groupDrag) {
        // Write only on change: every write renders EdgeRoutePublisher and
        // GroupWirePreview, and a still pointer must not cost 60 renders a second.
        const previous = $groupWireProximity.get();
        const unchanged =
          previous === proximity ||
          (previous !== null &&
            proximity !== null &&
            previous.target.nodeId === proximity.target.nodeId &&
            previous.target.handleId === proximity.target.handleId &&
            previous.distance === proximity.distance &&
            previous.snapped === proximity.snapped &&
            previous.connections === proximity.connections);
        if (!unchanged) {
          $groupWireProximity.set(proximity);
        }
      }

      // Integrate each node's velocity spring toward home + desired offset.
      // `anyMoving` keeps the release loop alive; `anyOffsetChanged` commits.
      // They differ on the settling step: the spring snaps `off` to `want`
      // and stops moving, but that snap is still a move the node must make,
      // or the store keeps the old position while the proximity distance
      // measures from the new offset.
      let anyMoving = false;
      let anyOffsetChanged = false;
      const movedThisFrame = new Set<string>();
      for (const id of Object.keys(springs)) {
        const s = springs[id];
        if (!s) {
          continue;
        }
        const want = desired[id] ?? { x: 0, y: 0 };
        const before = { x: s.off.x, y: s.off.y };
        if (id === caught?.nodeId) {
          // Held: no spring, so no lag behind a moving cursor. The velocity is
          // the frame's step, so a tear-off glides on from the motion it had.
          const gap = catchGapRef.current;
          gap.x *= CATCH_CLOSE;
          gap.y *= CATCH_CLOSE;
          if (Math.hypot(gap.x, gap.y) < SETTLE_EPS) {
            catchGapRef.current = { x: 0, y: 0 };
          }
          const next = {
            x: want.x - catchGapRef.current.x,
            y: want.y - catchGapRef.current.y,
          };
          s.vel = { x: next.x - s.off.x, y: next.y - s.off.y };
          s.off = next;
          if (s.off.x !== before.x || s.off.y !== before.y) {
            anyOffsetChanged = true;
            movedThisFrame.add(id);
          }
          continue;
        }
        const gliding = releasing || glidingRef.current.has(id);
        const stiffness = gliding ? RELEASE_STIFFNESS : p.stiffness;
        s.vel.x = (s.vel.x + (want.x - s.off.x) * stiffness) * DAMPING;
        s.vel.y = (s.vel.y + (want.y - s.off.y) * stiffness) * DAMPING;
        s.off.x += s.vel.x;
        s.off.y += s.vel.y;
        const moving =
          Math.abs(s.vel.x) > SETTLE_EPS ||
          Math.abs(s.vel.y) > SETTLE_EPS ||
          Math.abs(s.off.x - want.x) > SETTLE_EPS ||
          Math.abs(s.off.y - want.y) > SETTLE_EPS;
        if (moving) {
          anyMoving = true;
        } else {
          s.off = { x: want.x, y: want.y };
          s.vel = { x: 0, y: 0 };
        }
        if (s.off.x !== before.x || s.off.y !== before.y) {
          anyOffsetChanged = true;
          movedThisFrame.add(id);
        }
        if (
          Math.hypot(want.x - s.off.x, want.y - s.off.y) < GLIDE_DONE &&
          glidingRef.current.has(id)
        ) {
          glidingRef.current.delete(id);
        }
      }

      reportHeld(
        new Set(
          Object.entries(springs)
            .filter(
              ([, spring]) =>
                spring.off.x !== 0 ||
                spring.off.y !== 0 ||
                spring.vel.x !== 0 ||
                spring.vel.y !== 0
            )
            .map(([id]) => id)
        )
      );

      if (anyOffsetChanged) {
        setNodes((nodes) => {
          let changed = false;
          const restored = restoredIdsRef.current?.() ?? EMPTY_IDS;
          const out = nodes.map((n) => {
            const home = homes[n.id];
            const s = springs[n.id];
            if (!(home && s)) {
              return n;
            }
            const written = writtenRef.current[n.id];
            const movedByOther =
              written !== undefined &&
              (written.x !== n.position.x || written.y !== n.position.y);
            if (movedByOther) {
              if (restored.has(n.id) || n.dragging === true) {
                // The other writer owns this node now.
                delete springs[n.id];
                delete writtenRef.current[n.id];
                return n;
              }
              // A refit or a detach moved the node: carry the home with it.
              home.x += n.position.x - written.x;
              home.y += n.position.y - written.y;
              // Record the carry so an unrelated tick (another node still
              // springing) does not see the same stale `written` again and
              // re-apply the same shift on top of the one just made.
              writtenRef.current[n.id] = { x: n.position.x, y: n.position.y };
            }
            if (!movedThisFrame.has(n.id)) {
              return n;
            }
            const nextPos = { x: home.x + s.off.x, y: home.y + s.off.y };
            if (nextPos.x === n.position.x && nextPos.y === n.position.y) {
              return n;
            }
            changed = true;
            writtenRef.current[n.id] = nextPos;
            return { ...n, position: nextPos };
          });
          return changed ? out : nodes;
        });
      }

      if (releasing && !anyMoving) {
        springsRef.current = {};
        writtenRef.current = {};
        reportHeld(new Set());
        cancelAnimationFrame(raf);
        raf = 0;
        return;
      }
      if (scheduleNext) {
        raf = requestAnimationFrame(() => tick());
      }
    };

    if (active) {
      start();
      if (presentation && presentationHandle) {
        candidateRef.current = null;
        sampleRef.current = () => {
          const { connection } = storeApi.getState();
          if (
            canceled?.current ||
            !connection.inProgress ||
            connection.fromHandle !== presentationHandle ||
            !connection.pointer
          ) {
            return null;
          }
          if (zones) {
            const { x, y, zoom } = rf.getViewport();
            return candidateAt(
              {
                x: (connection.pointer.x - x) / zoom,
                y: (connection.pointer.y - y) / zoom,
              },
              true
            );
          }
          tick(false);
          return candidateRef.current;
        };
      }
      $socketZoneActive.set(zones);
      raf = requestAnimationFrame(() => tick());
    } else if (Object.keys(springsRef.current).length > 0) {
      $groupWireProximity.set(null);
      $gravitySnap.set(null);
      releasing = true;
      raf = requestAnimationFrame(() => tick());
    } else {
      $groupWireProximity.set(null);
      $gravitySnap.set(null);
    }
    if (!active) {
      finishSocketZone(false);
      $socketZoneActive.set(false);
    }

    return () => {
      sampleRef.current = null;
      if (raf) {
        cancelAnimationFrame(raf);
      }
    };
  }, [
    active,
    rf,
    storeApi,
    setNodes,
    reportHeld,
    zones,
    candidateAt,
    presentation,
    presentationHandle,
    canceled,
  ]);

  const restPositionOf = useCallback(
    (nodeId: string): Vec2 | undefined => {
      const written = writtenRef.current[nodeId];
      const home = homesRef.current[nodeId];
      const spring = springsRef.current[nodeId];
      if (home === undefined || spring === undefined || written === undefined) {
        return undefined;
      }
      if (spring.off.x === 0 && spring.off.y === 0) {
        return undefined;
      }
      const live = rf.getNode(nodeId)?.position;
      if (live === undefined) {
        return undefined;
      }
      // The document position is the live one minus gravity's own offset, so
      // a shift by another writer is reported at once.
      return {
        x: live.x - (written.x - home.x),
        y: live.y - (written.y - home.y),
      };
    },
    [rf]
  );

  return { candidateRef, candidateAt, restPositionOf, sampleCandidate };
}
