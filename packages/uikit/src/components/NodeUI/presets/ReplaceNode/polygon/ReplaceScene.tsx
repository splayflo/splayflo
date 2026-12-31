import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
} from "motion/react";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  KEY_ENTER,
  KEY_ESCAPE,
  KEY_SPACE,
  REGION_DELETE_KEYS,
  REGION_DRAG_THRESHOLD,
  REGION_KEY_MOVES,
} from "@/components/NodeUI/presets/ReplaceNode/constants";
import { transformRegion } from "@/components/NodeUI/presets/ReplaceNode/transformRegion";
import type {
  Point,
  Region,
  ReplaceSourceImage,
} from "@/components/NodeUI/presets/ReplaceNode/types";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/Tooltip";
import {
  MOTION_EASE,
  MOTION_MS,
  MOTION_SPRING,
  useMotionReduced,
} from "@/motion";
import { cn } from "@/utils/cn";
import { AssignmentMarkerFace } from "./AssignmentMarkerFace";
import { ANIMATION_RUNNING, MOVE, RESIZE_MODE, TOUCH } from "./constants";
import { NOTE_GAP, NOTE_INSET, notePlacement } from "./notePlacement";
import { type PolygonControl, PolygonHandles } from "./PolygonHandles";
import { PIN_TARGET, type PlacedPin, placePins } from "./placePins";
import { ResizeHandles } from "./ResizeHandles";
import { regionWithPoints } from "./regionWithPoints";
import { SelectionActions } from "./SelectionActions";

type Props = {
  displayWidth?: number;
  source: ReplaceSourceImage;
  regions: readonly Region[];
  selectedId: string | null;
  assignmentIds: readonly string[];
  choosing: boolean;
  readOnly: boolean;
  onChoose: (id: string) => void;
  onSelect: (id: string | null) => void;
  onDraw: (box: Omit<Region, "id" | "name">) => void;
  onTransform: (region: Region) => void;
  onRemove: (id: string) => void;
  onGestureChange: (active: boolean) => void;
  begin: () => boolean;
  finish: (canceled?: boolean) => void;
  onCancel: () => void;
  drawing: boolean;
  mode: "resize" | "points";
  zoom: Region | null;
  openPin: string | null;
  onOpenPin: (id: string | null) => void;
  onSelectMarker: (id: string) => void;
  onDismissPin: (id: string) => void;
  notePreview: (id: string) => string;
  noteEditor: (id: string, close: () => void) => ReactNode;
  actionsDisabled?: boolean;
  onModeChange?: (mode: "resize" | "points") => void;
  onZoom?: () => void;
};
function polygon(region: Region): Point[] {
  if (region.points) {
    return region.points.map((p) => ({
      x: region.x + p.x * region.width,
      y: region.y + p.y * region.height,
    }));
  }
  return [
    { x: region.x, y: region.y },
    { x: region.x + region.width, y: region.y },
    { x: region.x + region.width, y: region.y + region.height },
    { x: region.x, y: region.y + region.height },
  ];
}
export function ReplaceScene(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const pointControl = useRef<PolygonControl | null>(null);
  const [actionLayer, setActionLayer] = useState<SVGGElement | null>(null);
  const [pointDragging, setPointDragging] = useState(false);
  const [geometryCursor, setGeometryCursor] = useState<
    "point" | "remove" | "edge" | null
  >(null);
  const [width, setWidth] = useState(592);
  const [outerScale, setOuterScale] = useState(1);
  const [draft, setDraft] = useState<{ start: Point; end: Point } | null>(null);
  const drawing = useRef<{ pointerId: number; target: SVGSVGElement } | null>(
    null
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const moving = useRef<{
    region: Region;
    start: Point;
    scale: number;
    pointerId: number;
    moved: boolean;
    wasOpen: boolean;
    pins: PlacedPin[];
  } | null>(null);
  const suppressClick = useRef(false);

  const sw = props.source.width,
    sh = props.source.height;
  const full = { x: 0, y: 0, w: sw };
  const [frame, setFrame] = useState(full);
  const currentFrame = useRef(full);
  const reduced = useMotionReduced();
  const camera = useRef<{ stop: () => void } | null>(null);
  useLayoutEffect(() => {
    const region = props.zoom;
    const w = region
      ? Math.min(
          sw,
          Math.max(
            region.width * (width < 400 ? 1.2 : 1.65),
            ((region.height * sw) / sh) * (width < 400 ? 1.2 : 1.65),
            sw / 8
          )
        )
      : sw;
    const h = (w * sh) / sw;
    const target = region
      ? {
          x: Math.max(0, Math.min(sw - w, region.x + region.width / 2 - w / 2)),
          y: Math.max(
            0,
            Math.min(sh - h, region.y + region.height / 2 - h / 2)
          ),
          w,
        }
      : { x: 0, y: 0, w: sw };
    const start = currentFrame.current;
    const update = (t: number) => {
      const next = {
        x: start.x + (target.x - start.x) * t,
        y: start.y + (target.y - start.y) * t,
        w: start.w + (target.w - start.w) * t,
      };
      currentFrame.current = next;
      setFrame(next);
    };
    if (
      reduced ||
      (start.x === target.x && start.y === target.y && start.w === target.w)
    ) {
      update(1);
      return;
    }
    const run = animate(0, 1, {
      duration: MOTION_MS.camera / 1000,
      ease: MOTION_EASE.move,
      onUpdate: update,
    });
    camera.current = run;
    return () => {
      run.stop();
      camera.current = null;
    };
  }, [props.zoom, sw, sh, reduced, width < 400]);
  const viewX = frame.x,
    viewY = frame.y,
    scale = width / frame.w,
    screenScale = scale * outerScale,
    height = (width * sh) / sw;
  const bounds = { left: 0, top: 0, right: sw, bottom: sh };
  const selected = props.regions.find(
    (region) => region.id === props.selectedId
  );
  const held = moving.current;
  const heldRegion = held && props.regions.find((r) => r.id === held.region.id);
  // Direct manipulation keeps the original dock under the pointer until release.
  const pins =
    held && heldRegion
      ? held.pins.map((pin) =>
          pin.id !== held.region.id
            ? pin
            : {
                ...pin,
                center: {
                  x: pin.center.x + (heldRegion.x - held.region.x) * scale,
                  y: pin.center.y + (heldRegion.y - held.region.y) * scale,
                },
              }
        )
      : placePins(
          props.regions.map((r) => ({
            id: r.id,
            points: polygon(r).map((p) => ({
              x: (p.x - viewX) * scale,
              y: (p.y - viewY) * scale,
            })),
          })),
          width,
          height
        );
  const releaseFaces = useRef(new Map<SVGGElement, DOMRect>());
  useLayoutEffect(() => {
    if (draggedId || reduced) {
      return;
    }
    const runs: { marker: SVGGElement; run: AnimationPlaybackControls }[] = [];
    for (const [marker, from] of releaseFaces.current) {
      const to = marker.querySelector(".pin-face")?.getBoundingClientRect();
      const inverse = marker.getScreenCTM()?.inverse();
      if (inverse && to && (to.x !== from.x || to.y !== from.y)) {
        const delta = new DOMPoint(
          from.x - to.x,
          from.y - to.y,
          0,
          0
        ).matrixTransform(inverse);
        // Establish the release position before paint. Motion's first tick runs on the next frame.
        const offset = (fraction: number) => {
          marker.setAttribute(
            "transform",
            `translate(${delta.x * fraction} ${delta.y * fraction})`
          );
        };
        offset(1);
        runs.push({
          marker,
          run: animate(1, 0, {
            ...MOTION_SPRING.settle,
            onUpdate: offset,
            onComplete: () => marker.removeAttribute("transform"),
          }),
        });
      }
    }
    releaseFaces.current.clear();
    return () => {
      for (const { marker, run } of runs) {
        run.stop();
        marker.removeAttribute("transform");
      }
    };
  }, [draggedId, reduced, props.zoom, width]);
  const [previewPin, setPreviewPin] = useState<string | null>(null);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [placements, setPlacements] = useState<
    Record<string, ReturnType<typeof notePlacement>>
  >({});
  useLayoutEffect(() => {
    const scene = root.current;
    if (!(panel && scene && props.openPin)) {
      return;
    }
    const id = props.openPin;
    const pin = scene.querySelector(
      `[data-area-pin="${CSS.escape(props.openPin)}"]`
    );
    const face = pin?.querySelector(".pin-face");
    if (!(pin && face)) {
      return;
    }
    const update = () => {
      const blockers = Array.from(scene.querySelectorAll("[data-area-pin]"))
        .filter((el) => el !== pin)
        .map((el) => el.getBoundingClientRect());
      const next = notePlacement(
        pin.getBoundingClientRect(),
        face.getBoundingClientRect(),
        blockers,
        { width: panel.offsetWidth, height: panel.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight }
      );
      setPlacements((current) =>
        current[id]?.side === next.side &&
        current[id]?.align === next.align &&
        current[id]?.sideOffset === next.sideOffset
          ? current
          : { ...current, [id]: next }
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    observer.observe(face);
    observer.observe(scene);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [panel, props.openPin]);
  const currentPin = useRef(props.openPin);
  currentPin.current = props.openPin;
  const startMove = (
    region: Region,
    event: PointerEvent<HTMLElement | SVGElement>
  ) => {
    if (
      props.readOnly ||
      event.button !== 0 ||
      !root.current ||
      moving.current
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!props.begin()) {
      return;
    }
    moving.current = {
      region: { ...region },
      start: { x: event.clientX, y: event.clientY },
      scale: (root.current.getBoundingClientRect().width / width) * scale,
      pointerId: event.pointerId,
      moved: false,
      wasOpen: props.openPin === region.id,
      pins: pins.map((pin) => {
        const scene = root.current;
        const box = scene
          ?.querySelector(`[data-area-pin="${CSS.escape(pin.id)}"]`)
          ?.getBoundingClientRect();
        if (!(scene && box)) {
          return pin;
        }
        const frame = scene.getBoundingClientRect();
        return {
          ...pin,
          center: {
            x: ((box.x - frame.x + box.width / 2) * width) / frame.width,
            y: ((box.y - frame.y + box.height / 2) * width) / frame.width,
          },
        };
      }),
    };

    root.current.setPointerCapture(event.pointerId);
    root.current.focus({ preventScroll: true });
    setDraggedId(region.id);
    props.onSelectMarker(region.id);
    props.onGestureChange(true);
  };
  const endMove = (canceled: boolean, event?: PointerEvent<HTMLDivElement>) => {
    const held = moving.current;
    if (!held || (event && event.pointerId !== held.pointerId)) {
      return;
    }
    if (!(canceled || reduced)) {
      for (const marker of root.current?.querySelectorAll<SVGGElement>(
        "[data-marker]"
      ) ?? []) {
        const face = marker.querySelector(".pin-face");
        if (face) {
          releaseFaces.current.set(marker, face.getBoundingClientRect());
        }
      }
    }
    moving.current = null;
    suppressClick.current = canceled || held.moved;
    if (canceled) {
      props.onTransform(held.region);
    }
    props.finish(canceled);

    setDraggedId(null);
    props.onGestureChange(false);
    if (root.current?.hasPointerCapture(held.pointerId)) {
      root.current.releasePointerCapture(held.pointerId);
    }
    if (!(canceled || held.moved)) {
      props.onOpenPin(held.wasOpen ? null : held.region.id);
    }
  };
  const cancelDraft = () => {
    const held = drawing.current;
    if (!held) {
      return;
    }
    drawing.current = null;
    setDraft(null);
    props.finish(true);
    props.onGestureChange(false);
    if (held.target.hasPointerCapture(held.pointerId)) {
      held.target.releasePointerCapture(held.pointerId);
    }
  };
  useLayoutEffect(() => {
    if (moving.current) {
      endMove(true);
    }
    cancelDraft();
  }, [props.choosing, props.drawing, props.zoom, props.readOnly]);
  useLayoutEffect(
    () => () => {
      if (moving.current) {
        moving.current = null;
        props.finish(true);
        props.onGestureChange(false);
      }
      if (drawing.current) {
        drawing.current = null;
        props.finish(true);
        props.onGestureChange(false);
      }
    },
    []
  );

  useLayoutEffect(() => {
    const e = root.current;
    if (!e) {
      return;
    }
    const update = () => {
      // InlineExpand briefly detaches the source while moving it between slots.
      if (e.clientWidth > 0) {
        setWidth(e.clientWidth);
        const ratio = e.getBoundingClientRect().width / e.clientWidth;
        if (ratio > 0) {
          setOuterScale(ratio);
        }
      }
    };
    let measureFrame: number | null = null;
    const measure = () => {
      measureFrame = null;
      update();
      // CSS transitions start after their style mutation, including the reduced
      // motion rule's near-instant transition. Measure the rendered frames too.
      for (
        let ancestor: HTMLElement | null = e;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        if (
          ancestor
            .getAnimations?.()
            .some(
              (animation) =>
                (animation.playState === ANIMATION_RUNNING ||
                  animation.pending) &&
                animation.effect?.getTiming().iterations !==
                  Number.POSITIVE_INFINITY
            )
        ) {
          measureFrame = requestAnimationFrame(measure);
          break;
        }
      }
    };
    // The source moves between the node and InlineExpand's portal. Observe
    // current ancestors by containment rather than retaining the old chain.
    const transforms = new MutationObserver((records) => {
      if (
        records.some(
          (record) =>
            record.target instanceof Element && record.target.contains(e)
        )
      ) {
        if (measureFrame === null) {
          measureFrame = requestAnimationFrame(measure);
        }
      }
    });
    transforms.observe(e.ownerDocument.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
      subtree: true,
    });
    const observer = new ResizeObserver(update);
    observer.observe(e);
    update();
    return () => {
      observer.disconnect();
      transforms.disconnect();
      if (measureFrame !== null) {
        cancelAnimationFrame(measureFrame);
      }
    };
  }, []);
  useEffect(() => {
    if (
      props.selectedId &&
      !props.regions.some((r) => r.id === props.selectedId)
    ) {
      props.onSelect(props.regions[0]?.id ?? null);
    }
  }, [props.selectedId, props.regions]);
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        bounds.left,
        Math.min(
          bounds.right,
          viewX + ((event.clientX - rect.left) * frame.w) / rect.width
        )
      ),
      y: Math.max(
        bounds.top,
        Math.min(
          bounds.bottom,
          viewY + ((event.clientY - rect.top) * frame.w) / rect.width
        )
      ),
    };
  };
  const selectionActions =
    selected &&
    !props.readOnly &&
    !props.drawing &&
    props.onModeChange &&
    props.onZoom ? (
      <SelectionActions
        area={selected}
        areas={props.regions}
        choosing={props.choosing}
        compact={width < 400}
        disabled={Boolean(props.actionsDisabled || draggedId || pointDragging)}
        key={selected.id}
        mode={props.mode}
        number={
          props.regions.findIndex((region) => region.id === selected.id) + 1
        }
        onFinish={() => {
          root.current
            ?.querySelector<SVGSVGElement>('svg[role="application"]')
            ?.focus({ preventScroll: true });
          props.onSelect(null);
          if (props.zoom) {
            props.onZoom?.();
          }
        }}
        onMode={props.onModeChange}
        onRemove={() => {
          root.current
            ?.querySelector<SVGSVGElement>('svg[role="application"]')
            ?.focus({ preventScroll: true });
          props.onRemove(selected.id);
        }}
        onSelectArea={(id) => {
          root.current
            ?.querySelector<SVGSVGElement>('svg[role="application"]')
            ?.focus({ preventScroll: true });
          props.onSelect(id);
        }}
        onZoom={() => {
          root.current
            ?.querySelector<SVGSVGElement>('svg[role="application"]')
            ?.focus({ preventScroll: true });
          props.onZoom?.();
        }}
        zoomed={Boolean(props.zoom)}
      />
    ) : null;
  return (
    <>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions lint/a11y/useSemanticElements: This group routes geometry gestures and shortcuts without adding a second fieldset. */}
      <div
        aria-label="Polygon selection editor"
        className={cn(
          "relative outline-none outline-0",
          props.displayWidth !== undefined && "mx-auto w-fit max-w-full"
        )}
        data-dragging={draggedId || pointDragging ? true : undefined}
        data-draw={props.drawing || undefined}
        data-geometry-cursor={geometryCursor || undefined}
        data-replace-scene
        onClickCapture={(event) => {
          if (suppressClick.current && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
          suppressClick.current = false;
        }}
        onKeyDown={(event) => {
          if (event.target instanceof HTMLTextAreaElement) {
            return;
          }
          const remove = REGION_DELETE_KEYS.includes(event.key);
          const move = REGION_KEY_MOVES.find((item) => item.key === event.key);
          if (remove || move) {
            event.preventDefault();
            event.stopPropagation();
            if (
              props.readOnly ||
              (props.choosing && !remove) ||
              moving.current ||
              drawing.current ||
              pointDragging
            ) {
              return;
            }
            const target =
              event.target instanceof Element
                ? event.target.closest("[data-area-pin], [data-region]")
                : null;
            const id =
              target?.getAttribute("data-area-pin") ??
              target?.getAttribute("data-region") ??
              props.selectedId;
            const region = props.regions.find((item) => item.id === id);
            if (!region) {
              return;
            }
            if (remove) {
              event.currentTarget.focus({ preventScroll: true });
              props.onRemove(region.id);
            } else if (move) {
              const step = event.shiftKey ? 10 : 1;
              props.onTransform(
                transformRegion(
                  region,
                  { x: move.x * step, y: move.y * step },
                  props.source
                )
              );
            }
            return;
          }
          if (event.key === KEY_ESCAPE) {
            event.preventDefault();
            event.stopPropagation();
            if (moving.current) {
              endMove(true);
            } else if (drawing.current) {
              cancelDraft();
            } else {
              props.onCancel();
            }
          }
        }}
        onKeyDownCapture={() => camera.current?.stop()}
        onLostPointerCapture={(event) => {
          if (moving.current?.pointerId === event.pointerId) {
            endMove(true);
          }
        }}
        onPointerCancel={(event) => endMove(true, event)}
        onPointerDownCapture={(event) => {
          camera.current?.stop();
          if (
            (moving.current && event.pointerId !== moving.current.pointerId) ||
            (drawing.current && event.pointerId !== drawing.current.pointerId)
          ) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          suppressClick.current = false;
        }}
        onPointerLeave={() => pointControl.current?.hover(null)}
        onPointerMove={(event) => {
          const held = moving.current;
          if (!held || held.pointerId !== event.pointerId) {
            return;
          }
          const dx = event.clientX - held.start.x,
            dy = event.clientY - held.start.y;
          if (!held.moved && Math.hypot(dx, dy) < REGION_DRAG_THRESHOLD) {
            return;
          }
          held.moved = true;
          if (props.openPin) {
            props.onOpenPin(null);
          }
          props.onTransform({
            ...held.region,
            x:
              held.region.x +
              Math.max(
                Math.min(0, bounds.left - held.region.x),
                Math.min(
                  Math.max(0, bounds.right - held.region.x - held.region.width),
                  dx / held.scale
                )
              ),
            y:
              held.region.y +
              Math.max(
                Math.min(0, bounds.top - held.region.y),
                Math.min(
                  Math.max(
                    0,
                    bounds.bottom - held.region.y - held.region.height
                  ),
                  dy / held.scale
                )
              ),
          });
        }}
        onPointerMoveCapture={(event) => {
          const target = event.target;
          pointControl.current?.hover(
            target instanceof Element &&
              (target.closest('svg[role="application"]') ||
                target.hasAttribute("data-anchor-hit") ||
                target.hasAttribute("data-proximity-hit"))
              ? event
              : null
          );
        }}
        onPointerUp={(event) => endMove(false, event)}
        onWheelCapture={() => camera.current?.stop()}
        ref={root}
        role="group"
        tabIndex={-1}
      >
        <svg
          aria-label="Source image with polygon areas"
          className="block h-auto w-full touch-none select-none rounded-media outline-none outline-0"
          height={
            props.displayWidth !== undefined
              ? (props.displayWidth * sh) / sw
              : sh
          }
          onLostPointerCapture={(event) => {
            if (drawing.current?.pointerId === event.pointerId) {
              cancelDraft();
            }
          }}
          onPointerCancel={(event) => {
            if (drawing.current?.pointerId === event.pointerId) {
              cancelDraft();
            }
          }}
          onPointerDown={(event) => {
            if (!props.drawing || event.altKey) {
              if (
                !(props.drawing || props.choosing) &&
                event.target instanceof SVGImageElement
              ) {
                props.onSelect(null);
              }
              return;
            }
            if (
              event.target === event.currentTarget ||
              event.target instanceof SVGImageElement
            ) {
              event.preventDefault();
              const p = point(event);
              if (!props.begin()) {
                return;
              }
              event.currentTarget.focus({ preventScroll: true });
              drawing.current = {
                pointerId: event.pointerId,
                target: event.currentTarget,
              };
              setDraft({ start: p, end: p });
              event.currentTarget.setPointerCapture(event.pointerId);
              props.onGestureChange(true);
            }
          }}
          onPointerDownCapture={(event) => {
            if (!props.drawing) {
              pointControl.current?.press(event);
            }
          }}
          onPointerMove={(event) => {
            if (draft && drawing.current?.pointerId === event.pointerId) {
              setDraft({ ...draft, end: point(event) });
            }
          }}
          onPointerUp={(event) => {
            if (!draft || drawing.current?.pointerId !== event.pointerId) {
              return;
            }
            drawing.current = null;
            const { start, end } = draft;
            const box = {
              x: Math.min(start.x, end.x),
              y: Math.min(start.y, end.y),
              width: Math.abs(start.x - end.x),
              height: Math.abs(start.y - end.y),
            };
            if (box.width > 20 && box.height > 20) {
              props.onDraw(box);
            }
            props.finish();
            setDraft(null);
            props.onGestureChange(false);
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          role="application"
          tabIndex={-1}
          viewBox={`${viewX} ${viewY} ${width / scale} ${height / scale}`}
          width={props.displayWidth ?? sw}
        >
          <image height={sh} href={props.source.src} width={sw} />
          {[...props.regions]
            .sort((a, b) => b.width * b.height - a.width * a.height)
            .map((region) => {
              const points = polygon(region),
                tone = region.tone || "red";
              return (
                <g
                  className={cn(
                    "transition-opacity",
                    `area-${tone}`,
                    props.zoom &&
                      region.id !== props.selectedId &&
                      !props.choosing &&
                      "opacity-30"
                  )}
                  data-region={region.id}
                  data-selected={region.id === props.selectedId}
                  key={region.id}
                >
                  {/* biome-ignore lint/a11y/useSemanticElements: SVG polygon controls cannot be HTML buttons. */}
                  <path
                    aria-label={
                      props.choosing
                        ? `Toggle ${region.name} area`
                        : `Select ${region.name} area`
                    }
                    aria-pressed={
                      props.choosing
                        ? Boolean(props.assignmentIds?.includes(region.id))
                        : undefined
                    }
                    className={cn(
                      "proposed-outline",
                      props.choosing &&
                        !props.assignmentIds.includes(region.id) &&
                        "stroke-muted-foreground!",
                      props.choosing && "polygon-assign-hit",
                      props.choosing &&
                        props.assignmentIds?.includes(region.id) &&
                        "polygon-assigned"
                    )}
                    d={`M${points.map((p) => `${p.x},${p.y}`).join("L")}Z`}
                    data-draggable={props.choosing ? undefined : true}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (props.choosing) {
                        props.onChoose(region.id);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === KEY_ENTER || event.key === KEY_SPACE) {
                        event.preventDefault();
                        event.stopPropagation();
                        props.onChoose(region.id);
                      }
                    }}
                    onPointerDown={(event) => {
                      if (props.choosing) {
                        event.stopPropagation();
                        return;
                      }
                      event.preventDefault();
                      event.stopPropagation();
                      if (!event.altKey) {
                        props.onSelect(region.id);
                      }
                    }}
                    pointerEvents={props.drawing ? "none" : "all"}
                    role="button"
                    tabIndex={0}
                  />
                </g>
              );
            })}
          {selected &&
            !props.readOnly &&
            !props.choosing &&
            !props.drawing &&
            (width >= 400 || props.zoom) && (
              <g
                className={`area-${selected.tone || "red"}`}
                data-selection-controls={selected.id}
              >
                {props.mode === RESIZE_MODE ? (
                  actionLayer &&
                  createPortal(
                    <g
                      className={`area-${selected.tone || "red"}`}
                      transform={`scale(${scale})`}
                    >
                      <ResizeHandles
                        key={`resize-${selected.id}`}
                        onBegin={() => {
                          if (!props.begin()) {
                            return false;
                          }
                          props.onGestureChange(true);
                          return true;
                        }}
                        onChange={props.onTransform}
                        onEnd={(canceled) => {
                          props.finish(canceled);
                          props.onGestureChange(false);
                        }}
                        region={selected}
                        scale={screenScale}
                        source={props.source}
                      />
                    </g>,
                    actionLayer
                  )
                ) : (
                  <PolygonHandles
                    actionLayer={actionLayer}
                    bounds={bounds}
                    control={pointControl}
                    id={selected.id}
                    key={`points-${selected.id}`}
                    name={selected.name}
                    onBegin={(kind) => {
                      if (!props.begin()) {
                        return false;
                      }
                      setPointDragging(kind === MOVE);
                      props.onGestureChange(true);
                      return true;
                    }}
                    onChange={(next) =>
                      props.onTransform(regionWithPoints(selected, next))
                    }
                    onEnd={(canceled) => {
                      setPointDragging(false);
                      props.finish(canceled);
                      props.onGestureChange(false);
                    }}
                    onHoverChange={setGeometryCursor}
                    overlayScale={scale}
                    points={polygon(selected)}
                    scale={screenScale}
                  />
                )}
              </g>
            )}
          {draft && (
            <rect
              className="proposed-outline area-red"
              height={Math.abs(draft.end.y - draft.start.y)}
              width={Math.abs(draft.end.x - draft.start.x)}
              x={Math.min(draft.start.x, draft.end.x)}
              y={Math.min(draft.start.y, draft.end.y)}
            />
          )}
        </svg>
        {/* biome-ignore lint/a11y/useSemanticElements: This SVG positions a group of individually named HTML buttons over the image. */}
        <svg
          aria-label="Area markers"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full overflow-visible",
            props.mode === RESIZE_MODE ? "z-3" : "z-1"
          )}
          role="group"
          viewBox={`0 0 ${width} ${height}`}
        >
          <g
            className={cn("transition-opacity", props.drawing && "opacity-40")}
          >
            {pins.map(({ id, center, side: dock }) => {
              const index = props.regions.findIndex((r) => r.id === id);
              const region = props.regions[index],
                active = id === props.selectedId,
                assigned = props.assignmentIds?.includes(id);
              const preview = props.notePreview(id);
              const closeNote = () => {
                root.current
                  ?.querySelector<HTMLButtonElement>(
                    `[data-area-pin="${CSS.escape(id)}"]`
                  )
                  ?.focus({ preventScroll: true });
                props.onDismissPin(id);
              };
              const leftmost = pins.every((pin) => pin.center.x >= center.x);
              const rightmost = pins.every((pin) => pin.center.x <= center.x);
              const highest = pins.every((pin) => pin.center.y >= center.y);
              const lowest = pins.every((pin) => pin.center.y <= center.y);
              const box = root.current?.getBoundingClientRect();
              const leftRoom = box ? box.left + center.x : 0;
              const rightRoom = box
                ? window.innerWidth - box.left - center.x
                : 0;
              const side = highest
                ? "top"
                : lowest
                  ? "bottom"
                  : leftmost && leftRoom >= 270
                    ? "left"
                    : rightmost && rightRoom >= 270
                      ? "right"
                      : "top";
              const align =
                highest || lowest
                  ? "center"
                  : leftmost
                    ? "end"
                    : rightmost
                      ? "start"
                      : "center";
              return (
                <g
                  className={cn(
                    `area-${region.tone ?? "red"}`,
                    props.zoom && !active && !props.choosing && "invisible"
                  )}
                  data-marker={id}
                  key={id}
                >
                  <foreignObject
                    height={PIN_TARGET}
                    overflow="visible"
                    width={PIN_TARGET}
                    x={center.x - PIN_TARGET / 2}
                    y={center.y - PIN_TARGET / 2}
                  >
                    <Popover
                      onOpenChange={(next) => {
                        if (next) {
                          props.onOpenPin(id);
                        } else {
                          props.onDismissPin(id);
                        }
                      }}
                      open={
                        props.openPin === id &&
                        !props.choosing &&
                        !props.drawing
                      }
                    >
                      <Tooltip
                        onOpenChange={(next) =>
                          setPreviewPin((current) =>
                            next ? id : current === id ? null : current
                          )
                        }
                        open={
                          Boolean(preview) &&
                          previewPin === id &&
                          hoveredPin === id &&
                          !props.openPin &&
                          !props.drawing &&
                          !props.choosing &&
                          !draggedId
                        }
                      >
                        <PopoverAnchor asChild>
                          <TooltipTrigger asChild>
                            <button
                              aria-expanded={
                                props.choosing
                                  ? undefined
                                  : props.openPin === id
                              }
                              aria-label={
                                props.choosing
                                  ? `Toggle ${region.name} target`
                                  : `Instructions for ${region.name}, area ${index + 1}`
                              }
                              aria-pressed={
                                props.choosing ? assigned : undefined
                              }
                              className="area-pin group pointer-events-auto relative flex size-full touch-none select-none items-center justify-center p-px outline-none"
                              data-active={props.choosing ? assigned : active}
                              data-area-pin={id}
                              data-dock={dock}
                              disabled={props.drawing || props.readOnly}
                              onClick={(event) => {
                                if (props.choosing) {
                                  props.onChoose(id);
                                } else if (event.detail === 0) {
                                  props.onOpenPin(
                                    props.openPin === id ? null : id
                                  );
                                }
                              }}
                              onPointerDown={(event) => {
                                setHoveredPin(null);
                                if (!props.choosing) {
                                  startMove(region, event);
                                }
                              }}
                              onPointerEnter={(event) => {
                                if (event.pointerType !== TOUCH) {
                                  setHoveredPin(id);
                                }
                              }}
                              onPointerLeave={() => setHoveredPin(null)}
                              type="button"
                            >
                              <AssignmentMarkerFace
                                assigned={assigned}
                                choosing={props.choosing}
                                number={index + 1}
                              />
                            </button>
                          </TooltipTrigger>
                        </PopoverAnchor>
                        <TooltipContent
                          align={align}
                          className="pointer-events-none grid max-w-48 gap-1"
                          side={side}
                        >
                          <strong>{region.name}</strong>
                          <span className="line-clamp-3">{preview}</span>
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        align={placements[id]?.align ?? align}
                        aria-hidden={props.openPin !== id}
                        aria-label={`Instructions for ${region.name}`}
                        className="w-72 max-w-[calc(100vw-16px)] p-2.5 data-[state=closed]:pointer-events-none"
                        collisionPadding={NOTE_INSET}
                        data-inline-expand-focus-portal
                        inert={props.openPin !== id}
                        onCloseAutoFocus={(e) => {
                          e.preventDefault();
                          if (
                            !currentPin.current &&
                            (document.activeElement === document.body ||
                              document.activeElement?.closest(
                                '[role="dialog"]'
                              ))
                          ) {
                            root.current
                              ?.querySelector<HTMLButtonElement>(
                                `[data-area-pin="${CSS.escape(id)}"]`
                              )
                              ?.focus({ preventScroll: true });
                          }
                        }}
                        onEscapeKeyDown={(e) => {
                          e.preventDefault();
                          closeNote();
                        }}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === KEY_ESCAPE) {
                            e.preventDefault();
                            closeNote();
                          }
                        }}
                        onOpenAutoFocus={(event) => event.preventDefault()}
                        onPointerDown={(e) => e.stopPropagation()}
                        ref={props.openPin === id ? setPanel : undefined}
                        side={placements[id]?.side ?? side}
                        sideOffset={placements[id]?.sideOffset ?? NOTE_GAP}
                      >
                        {props.noteEditor(id, closeNote)}
                      </PopoverContent>
                    </Popover>
                  </foreignObject>
                </g>
              );
            })}
          </g>
        </svg>
        <svg
          aria-label="Polygon point actions"
          className="pointer-events-none absolute inset-0 z-2 h-full w-full"
          viewBox={`0 0 ${width} ${height}`}
        >
          <title>Polygon editing controls</title>
          <g
            ref={setActionLayer}
            transform={`translate(${-viewX * scale} ${-viewY * scale})`}
          />
        </svg>
      </div>
      <AnimatePresence initial={false}>{selectionActions}</AnimatePresence>
    </>
  );
}
