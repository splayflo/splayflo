import {
  useReactFlow,
  useStore,
  useStoreApi,
  ViewportPortal,
} from "@xyflow/react";
import { useEffect, useId, useRef, useState } from "react";
import {
  type NodeSocketModality,
  socketColorClasses,
} from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import { MOTION_MS, MOTION_SPRING, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { SOCKET_ZONE, SOCKET_ZONE_STYLE } from "./constants";
import { roundedMembrane } from "./roundedMembrane";
import { $socketZoneGesture, $socketZoneSettling } from "./state";
import type { ZoneGesture, ZoneTarget } from "./types";

type Visual = {
  key: string;
  owner: number;
  target: ZoneTarget;
  tip: { x: number; y: number };
  velocity: { x: number; y: number };
  radius: number;
  radiusVelocity: number;
  opacity: number;
  phase: "drag" | "retire" | "release";
  started: number;
  age: number;
  releaseRadius: number;
  settling: boolean;
  release?: ZoneGesture["release"];
  socket?: NodeSocketModality;
};

/** The accepted rounded lobes; this overlay never participates in hit testing. */
export function SocketZones({
  socketFor,
}: {
  socketFor?: (
    nodeId: string,
    handleId: string
  ) => NodeSocketModality | undefined;
}) {
  const reduced = useMotionReduced();
  const rf = useReactFlow();
  const storeApi = useStoreApi();
  const filter = useId();
  const visuals = useRef<Visual[]>([]);
  const currentInput = useRef<ZoneGesture | null>(null);
  const socketForRef = useRef(socketFor);
  socketForRef.current = socketFor;
  const [frame, setFrame] = useState<Visual[]>([]);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let input: ZoneGesture | null = null;
    const tick = (now: number) => {
      raf = 0;
      const elapsed = Math.max(0, (now - last) / 1000);
      last = now;
      let moving = false;
      const settling: typeof $socketZoneSettling.value = {};
      for (const visual of visuals.current) {
        const selected =
          input?.phase === "drag" &&
          input.id === visual.owner &&
          input.target?.nodeId === visual.target.nodeId &&
          input.target.handleId === visual.target.handleId;
        if (input?.phase === "drag" && input.id === visual.owner) {
          visual.tip = { ...input.tip };
        }
        if (selected) {
          visual.phase = "drag";
        } else if (visual.phase === "drag") {
          visual.phase = "retire";
        }
        visual.age =
          (now - visual.started) *
          (visual.phase === "release" ? SOCKET_ZONE_STYLE.releaseSpeed : 1);
        const distance = Math.hypot(
          visual.tip.x - visual.target.home.x,
          visual.tip.y - visual.target.home.y
        );
        const desiredRadius =
          SOCKET_ZONE.radius *
          Math.max(0, 1 - (distance / SOCKET_ZONE.influence) ** 2);
        const desiredOpacity = selected ? 1 : 0;
        if (reduced) {
          visual.radius = desiredRadius;
          visual.opacity = desiredOpacity;
          visual.release = undefined;
        } else {
          let remaining =
            elapsed *
            (visual.phase === "release" ? SOCKET_ZONE_STYLE.releaseSpeed : 1);
          while (remaining > 0) {
            const dt = Math.min(remaining, 1 / 120);
            remaining -= dt;
            if (visual.phase !== "release") {
              visual.radiusVelocity +=
                ((desiredRadius - visual.radius) *
                  MOTION_SPRING.settle.stiffness -
                  visual.radiusVelocity * MOTION_SPRING.settle.damping) *
                dt;
              visual.radius += visual.radiusVelocity * dt;
            } else {
              for (const axis of ["x", "y"] satisfies ("x" | "y")[]) {
                visual.velocity[axis] +=
                  ((visual.target.home[axis] - visual.tip[axis]) *
                    MOTION_SPRING.settle.stiffness -
                    visual.velocity[axis] * MOTION_SPRING.settle.damping) *
                  dt;
                visual.tip[axis] += visual.velocity[axis] * dt;
              }
            }
          }
          if (visual.phase === "release") {
            visual.opacity =
              visual.age < MOTION_MS.camera + MOTION_MS.feedback ? 1 : 0;
            const gap = Math.hypot(
              visual.tip.x - visual.target.home.x,
              visual.tip.y - visual.target.home.y
            );
            const speed = Math.hypot(visual.velocity.x, visual.velocity.y);
            if (gap > 0.05 || speed > 0.05) {
              visual.settling = true;
              if (visual.release) {
                settling[visual.release.edgeId] = {
                  side: visual.release.side,
                  point: { ...visual.tip },
                };
              }
              moving = true;
            } else {
              visual.settling = false;
            }
            moving ||= visual.opacity > 0;
          } else {
            const change = (elapsed * 1000) / MOTION_MS.feedback;
            visual.opacity += Math.max(
              -change,
              Math.min(change, desiredOpacity - visual.opacity)
            );
            moving ||=
              Math.abs(visual.radius - desiredRadius) > 0.01 ||
              Math.abs(visual.radiusVelocity) > 0.01 ||
              visual.opacity !== desiredOpacity;
          }
        }
      }
      const previous = $socketZoneSettling.get();
      if (Object.keys(previous).length || Object.keys(settling).length) {
        $socketZoneSettling.set(settling);
      }
      visuals.current = visuals.current.filter(
        (visual) =>
          visual.opacity > 0 ||
          visual.phase === "drag" ||
          (visual.release && visual.settling)
      );
      setFrame(
        visuals.current.map((visual) => ({ ...visual, tip: { ...visual.tip } }))
      );
      if (moving && !reduced) {
        raf = requestAnimationFrame(tick);
      }
    };
    const receive = (next: ZoneGesture | null) => {
      input = next;
      currentInput.current = next;
      const now = performance.now();
      // A settled loop has no elapsed animation to integrate. A release or a
      // new target starts now, even after the person held still for seconds.
      if (!raf) {
        last = now;
      }
      if (next?.phase === "drag" && next.target) {
        const key = `${next.id}:${next.target.nodeId}:${next.target.handleId}`;
        if (!visuals.current.some((visual) => visual.key === key)) {
          const source = next.from?.isSource ? next.from : next.target;
          visuals.current.push({
            key,
            owner: next.id,
            target: next.target,
            tip: { ...next.tip },
            velocity: { x: 0, y: 0 },
            radius:
              SOCKET_ZONE.radius *
              Math.max(
                0,
                1 -
                  (Math.hypot(
                    next.tip.x - next.target.home.x,
                    next.tip.y - next.target.home.y
                  ) /
                    SOCKET_ZONE.influence) **
                    2
              ),
            radiusVelocity: 0,
            opacity: 0,
            phase: "drag",
            started: now,
            age: 0,
            releaseRadius: 0,
            settling: false,
            socket: source
              ? socketForRef.current?.(source.nodeId, source.handleId)
              : undefined,
          });
        }
      }
      for (const visual of visuals.current) {
        if (
          next?.phase === "drag" &&
          next.id !== visual.owner &&
          next.from?.nodeId === visual.target.nodeId &&
          next.from.handleId === visual.target.handleId
        ) {
          visual.phase = "retire";
          visual.release = undefined;
        }
        if (next?.id === visual.owner && next.phase !== "drag") {
          visual.phase =
            next.phase === "release" &&
            next.target?.nodeId === visual.target.nodeId &&
            next.target.handleId === visual.target.handleId
              ? "release"
              : "retire";
          visual.started = now;
          visual.releaseRadius = visual.radius;
          visual.release =
            visual.phase === "release" ? next.release : undefined;
          if (visual.phase === "release") {
            visual.opacity = 1;
          }
        }
      }
      // Process pointer changes immediately. A still pointer runs only until settled.
      if (raf) {
        cancelAnimationFrame(raf);
      }
      tick(now);
    };
    const off = $socketZoneGesture.subscribe(receive);
    const offGraph = storeApi.subscribe((state, previous) => {
      if (state.edges === previous.edges && state.nodes === previous.nodes) {
        return;
      }
      const retained = visuals.current.filter(
        (visual) =>
          !visual.release ||
          (state.nodeLookup.has(visual.target.nodeId) &&
            state.edges.some((edge) => edge.id === visual.release?.edgeId))
      );
      if (retained.length === visuals.current.length) {
        return;
      }
      const ids = new Set(
        retained.flatMap((visual) =>
          visual.release ? [visual.release.edgeId] : []
        )
      );
      $socketZoneSettling.set(
        Object.fromEntries(
          Object.entries($socketZoneSettling.get()).filter(([id]) =>
            ids.has(id)
          )
        )
      );
      visuals.current = retained;
      setFrame(
        retained.map((visual) => ({ ...visual, tip: { ...visual.tip } }))
      );
    });
    return () => {
      off();
      offGraph();
      if (raf) {
        cancelAnimationFrame(raf);
      }
      visuals.current = [];
      $socketZoneSettling.set({});
    };
  }, [reduced, storeApi]);

  const pointer =
    currentInput.current?.phase === "drag" ? currentInput.current : null;
  const pointerSource = pointer?.from?.isSource
    ? pointer.from
    : pointer?.target;
  const pointerSocket = pointerSource
    ? socketFor?.(pointerSource.nodeId, pointerSource.handleId)
    : undefined;
  const visible = frame.length > 0 || pointer !== null;
  const zIndex = useStore((state) => {
    // Stay above the native connection line (1001) and the actual node
    // stack, including selection, frames, and canvas-provided z-indices.
    let top = 1001;
    if (visible) {
      for (const node of state.nodeLookup.values()) {
        if (!node.hidden && Number.isFinite(node.internals.z)) {
          top = Math.max(top, node.internals.z);
        }
      }
    }
    // The portal follows the nodes in paint order if CSS clamps both layers.
    return Math.min(Math.ceil(top) + 1, 2_147_483_647);
  });
  return (
    <ViewportPortal>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-px w-px overflow-visible text-muted-foreground"
        data-slot="socket-zones"
        style={{ zIndex }}
      >
        <defs>
          <filter height="300%" id={filter} width="300%" x="-100%" y="-100%">
            <feGaussianBlur stdDeviation={SOCKET_ZONE_STYLE.blur} />
          </filter>
        </defs>
        {frame.map((visual) => {
          const release = visual.phase === "release";
          const collapse = release
            ? Math.max(0, 1 - visual.age / MOTION_MS.feedback)
            : 1;
          const radius = release
            ? 8 + (visual.releaseRadius - 8) * collapse
            : visual.radius;
          const shape = roundedMembrane(
            visual.target.home,
            visual.tip,
            radius,
            SOCKET_ZONE_STYLE.tipRadius * collapse,
            SOCKET_ZONE_STYLE.neckLength * collapse
          );
          const progress = Math.min(
            1,
            visual.age / (MOTION_MS.camera + MOTION_MS.feedback)
          );
          const node = release
            ? rf.getInternalNode(visual.target.nodeId)
            : undefined;
          const box = node?.internals.positionAbsolute;
          const width = node?.measured.width ?? 0;
          const height = node?.measured.height ?? 0;
          return (
            <g
              className={cn(
                visual.socket &&
                  socketColorClasses(visual.socket.shape, visual.socket.subtype)
                    .text
              )}
              data-phase={visual.phase}
              data-state={shape.state}
              data-target={`${visual.target.nodeId}:${visual.target.handleId}`}
              key={visual.key}
              opacity={visual.opacity}
            >
              {reduced ? (
                <circle
                  cx={visual.target.home.x}
                  cy={visual.target.home.y}
                  fill="currentColor"
                  fillOpacity={SOCKET_ZONE_STYLE.fill}
                  r={SOCKET_ZONE.radius}
                  stroke="currentColor"
                  strokeOpacity={SOCKET_ZONE_STYLE.borderOpacity}
                  strokeWidth={SOCKET_ZONE_STYLE.border}
                />
              ) : (
                <path
                  d={shape.path}
                  data-slot="socket-zone-membrane"
                  fill="currentColor"
                  fillOpacity={SOCKET_ZONE_STYLE.fill * collapse}
                  filter={`url(#${filter})`}
                  stroke="currentColor"
                  strokeOpacity={SOCKET_ZONE_STYLE.borderOpacity * collapse}
                  strokeWidth={SOCKET_ZONE_STYLE.border}
                />
              )}
              {release ? (
                <circle
                  cx={visual.tip.x}
                  cy={visual.tip.y}
                  fill="currentColor"
                  r={SOCKET_ZONE.dotRadius * collapse}
                />
              ) : null}
              {release && !reduced && box && width > 0 && height > 0
                ? [0, 0.25].map((offset) => (
                    <rect
                      className="[rx:var(--radius-node)]"
                      fill="none"
                      height={height}
                      key={offset}
                      opacity={0.85 * (1 - progress)}
                      pathLength="1"
                      stroke="currentColor"
                      strokeDasharray={`${7 / (2 * (width + height))} 1`}
                      strokeDashoffset={-(progress + offset)}
                      strokeWidth="1.2"
                      width={width}
                      x={box.x}
                      y={box.y}
                    />
                  ))
                : null}
            </g>
          );
        })}
        {pointer ? (
          <circle
            className={cn(
              pointerSocket &&
                socketColorClasses(pointerSocket.shape, pointerSocket.subtype)
                  .text
            )}
            cx={pointer.tip.x}
            cy={pointer.tip.y}
            data-slot="socket-zone-tip"
            fill="currentColor"
            r={SOCKET_ZONE.dotRadius}
          />
        ) : null}
      </svg>
    </ViewportPortal>
  );
}
