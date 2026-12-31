import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
} from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";
import { LocateFixed, Scan, ZoomIn, ZoomOut } from "@/icons";
import { MOTION_EASE, MOTION_MS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import type {
  ImageTransitionEdit,
  ImageTransitionFraming,
  ImageTransitionImageCoverage,
  ImageTransitionPoint,
  ImageTransitionSource,
} from "./ImageTransition.types";
import { ImageTransitionPointDetail } from "./ImageTransitionPointDetail";
import { ImageTransitionPointMarker } from "./ImageTransitionPointMarker";
import { coverImageTransitionFraming } from "./utils/coverImageTransitionFraming";
import { imageTransitionPointView } from "./utils/imageTransitionPointView";

/** A source image is always directly editable beside its live result. Inspection never edits camera framing. */
export function ImageTransitionPointEditor({
  source,
  label,
  point,
  onChange,
  disabledPoint = false,
  help,
  framing,
  coverage,
  fit = { x: 1, y: 1 },
  onSelect,
  selected,
}: {
  source: ImageTransitionSource;
  label: string;
  point: ImageTransitionPoint;
  onChange: (point: ImageTransitionPoint, gesture: ImageTransitionEdit) => void;
  disabledPoint?: boolean;
  help?: string;
  framing?: ImageTransitionFraming;
  coverage?: ImageTransitionImageCoverage;
  fit?: { x: number; y: number };
  onSelect?: () => void;
  selected?: boolean;
}) {
  const near = framing
    ? coverImageTransitionFraming({ ...framing, x: 0, y: 0 }, fit, 1, 0)
    : { x: 0, y: 0 };
  const far = framing
    ? coverImageTransitionFraming({ ...framing, x: 1, y: 1 }, fit, 1, 0)
    : { x: 1, y: 1 };
  const locked = framing ? near.x === far.x && near.y === far.y : disabledPoint;
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState({ zoom: 1, center: { x: 0.5, y: 0.5 } });
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const crop =
    framing && size
      ? (() => {
          const aspect = ((size.width / size.height) * fit.x) / fit.y;
          const pose = coverImageTransitionFraming(
            framing,
            fit,
            aspect,
            framing.rotation ?? 0,
            coverage?.padding ??
              Math.abs(framing.bend ?? 0) * 0.16 +
                Math.abs(framing.noise ?? 0) * 0.05,
            coverage
          );
          const angle = ((framing.rotation ?? 0) * Math.PI) / 180,
            c = Math.cos(angle),
            s = Math.sin(angle);
          return [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ]
            .map(([x = 0, y = 0]) => {
              const dx = x * aspect;
              return `${(pose.x + (((c * dx - s * y) / aspect) * fit.x) / pose.zoom / (framing.stretchX ?? 1)) * size.width},${(pose.y + ((s * dx + c * y) * fit.y) / pose.zoom / (framing.stretchY ?? 1)) * size.height}`;
            })
            .join(" ");
        })()
      : undefined;
  const svg = useRef<SVGSVGElement>(null);
  const current = useRef(point);
  current.current = point;
  const viewRef = useRef(view);
  viewRef.current = view;
  const space = useRef(false);
  const reduced = useMotionReduced();
  const cameraMotion = useRef<AnimationPlaybackControls | null>(null);
  const cameraTarget = useRef(view);
  const numericGesture = useRef<string | null>(null);
  const drag = useRef<{
    id: string;
    start: ImageTransitionPoint;
    position: DOMPoint;
    matrix: DOMMatrix;
    pan: boolean;
    view: typeof view;
  } | null>(null);
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) {
      return;
    }
    const measure = () => {
      const box = element.getBoundingClientRect();
      setStageSize((previous) =>
        previous.width === box.width && previous.height === box.height
          ? previous
          : { width: box.width, height: box.height }
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    loadStageImage(source.src, controller.signal)
      .then((image) => {
        if (!controller.signal.aborted) {
          setSize({ width: image.naturalWidth, height: image.naturalHeight });
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load this image."
          );
        }
      });
    return () => {
      controller.abort();
      cameraMotion.current?.stop();
      drag.current = null;
      numericGesture.current = null;
    };
  }, [source.src]);
  useEffect(() => {
    if (reduced && cameraMotion.current) {
      cameraMotion.current.stop();
      cameraMotion.current = null;
      setView(cameraTarget.current);
    }
  }, [reduced]);
  useEffect(() => {
    const element = svg.current;
    if (!(element && size)) {
      return;
    }
    const wheel = (event: WheelEvent) => {
      const matrix = element.getScreenCTM();
      if (!matrix) {
        return;
      }
      event.preventDefault();
      cameraMotion.current?.stop();
      cameraMotion.current = null;
      const position = new DOMPoint(
        event.clientX,
        event.clientY
      ).matrixTransform(matrix.inverse());
      setView((previous) =>
        imageTransitionPointView(
          previous,
          previous.zoom * Math.exp(-event.deltaY * 0.002),
          { x: position.x / size.width, y: position.y / size.height }
        )
      );
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [size]);
  const moveCamera = (target: typeof view) => {
    cameraMotion.current?.stop();
    cameraTarget.current = target;
    if (reduced) {
      cameraMotion.current = null;
      setView(target);
      return;
    }
    const from = viewRef.current;
    cameraMotion.current = animate(0, 1, {
      duration: MOTION_MS.camera / 1000,
      ease: MOTION_EASE.move,
      onUpdate: (progress) =>
        setView({
          zoom: from.zoom + (target.zoom - from.zoom) * progress,
          center: {
            x: from.center.x + (target.center.x - from.center.x) * progress,
            y: from.center.y + (target.center.y - from.center.y) * progress,
          },
        }),
      onComplete: () => {
        cameraMotion.current = null;
      },
    });
  };
  const editNumber = (next: ImageTransitionPoint, final = false) => {
    cameraMotion.current?.stop();
    cameraMotion.current = null;
    const id = numericGesture.current ?? crypto.randomUUID();
    numericGesture.current = final ? null : id;
    current.current = next;
    onChange(next, { id, final });
  };
  const finish = (cancel = false) => {
    const active = drag.current;
    if (!active) {
      return;
    }
    drag.current = null;
    setDragging(false);
    if (active.pan) {
      if (cancel) {
        setView(active.view);
      }
    } else {
      const next = cancel ? active.start : current.current;
      current.current = next;
      onChange(next, { id: active.id, final: true });
    }
  };
  const width = size?.width ?? 1,
    height = size?.height ?? 1;
  const scale =
    Math.min(stageSize.width / width, stageSize.height / height) * view.zoom;
  const markerRadius =
    scale > 0 ? 18 / scale : (Math.min(width, height) * 0.06) / view.zoom;
  const pointViewX = (point.x - view.center.x) * view.zoom + 0.5;
  const pointViewY = (point.y - view.center.y) * view.zoom + 0.5;
  return (
    <section
      aria-label={`${label}: ${source.name}`}
      className="flex h-full min-w-0 flex-col gap-3"
      data-slot="image-transition-point-editor"
      onFocusCapture={() => {
        if (!selected) {
          onSelect?.();
        }
      }}
    >
      <div className="flex min-h-10 min-w-0 flex-col gap-1">
        {onSelect ? (
          <Button
            aria-label={`Edit ${label.toLowerCase()}`}
            aria-pressed={selected}
            className="w-fit"
            onClick={onSelect}
            size="xs"
            variant={selected ? "outline" : "plain"}
          >
            {label}
          </Button>
        ) : (
          <h3 className="font-medium text-sm">{label}</h3>
        )}
        <span
          className="truncate text-meta text-muted-foreground"
          title={source.name}
        >
          {source.name}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          <Button
            aria-label={`Zoom out ${label.toLowerCase()}`}
            disabled={view.zoom <= 1}
            onClick={() =>
              moveCamera(
                imageTransitionPointView(
                  viewRef.current,
                  viewRef.current.zoom / 2,
                  point
                )
              )
            }
            size="xs"
            variant="plain"
          >
            <ZoomOut className="size-3.5" />
          </Button>
          <span className="min-w-8 text-center font-mono text-meta">
            {view.zoom <= 1.001 ? "Fit" : `${Number(view.zoom.toFixed(1))}×`}
          </span>
          <Button
            aria-label={`Zoom in ${label.toLowerCase()}`}
            disabled={view.zoom >= 16}
            onClick={() =>
              moveCamera(
                imageTransitionPointView(
                  viewRef.current,
                  viewRef.current.zoom * 2,
                  point
                )
              )
            }
            size="xs"
            variant="plain"
          >
            <ZoomIn className="size-3.5" />
          </Button>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            aria-label={`Center ${label.toLowerCase()} target`}
            onClick={() => {
              const zoom = Math.max(2, viewRef.current.zoom);
              moveCamera(
                imageTransitionPointView({ zoom, center: point }, zoom, point)
              );
            }}
            size="xs"
            title="Center on the target"
            variant="plain"
          >
            <LocateFixed className="size-3.5" />
          </Button>
          <Button
            aria-label={`Fit ${label.toLowerCase()}`}
            onClick={() => moveCamera({ zoom: 1, center: { x: 0.5, y: 0.5 } })}
            size="xs"
            title="Fit the original image"
            variant="plain"
          >
            <Scan className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="relative min-h-56 flex-1">
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: A directly editable 2D image coordinate, with equivalent labeled numeric controls. */}
        <svg
          aria-label={`${label} point on ${source.name}. Click or drag; arrows move one pixel, Shift ten.`}
          className={cn(
            "absolute inset-0 h-full w-full touch-none rounded-media border bg-black/15 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            selected ? "border-foreground/50" : "border-border"
          )}
          data-draggable
          data-dragging={dragging || undefined}
          data-slot="image-transition-point-workspace"
          onBlur={() => {
            space.current = false;
            setFocused(false);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={(event) => {
            cameraMotion.current?.stop();
            cameraMotion.current = null;
            if (event.key === "Escape" && drag.current) {
              event.preventDefault();
              finish(true);
              return;
            }
            if (event.key === " ") {
              event.preventDefault();
              space.current = true;
              return;
            }
            if (!size || locked) {
              return;
            }
            const step = event.shiftKey ? 10 : 1;
            const dx =
              event.key === "ArrowLeft"
                ? -step
                : event.key === "ArrowRight"
                  ? step
                  : 0;
            const dy =
              event.key === "ArrowUp"
                ? -step
                : event.key === "ArrowDown"
                  ? step
                  : 0;
            if (!(dx || dy)) {
              return;
            }
            event.preventDefault();
            const next = {
              x: Math.max(near.x, Math.min(far.x, point.x + dx / width)),
              y: Math.max(near.y, Math.min(far.y, point.y + dy / height)),
            };
            current.current = next;
            onChange(next, { id: crypto.randomUUID(), final: true });
          }}
          onKeyUp={(event) => {
            if (event.key === " ") {
              space.current = false;
            }
          }}
          onLostPointerCapture={() => finish()}
          onPointerCancel={() => finish(true)}
          onPointerDown={(event) => {
            if (!size || (event.button !== 0 && event.button !== 1)) {
              return;
            }
            cameraMotion.current?.stop();
            cameraMotion.current = null;
            const matrix = event.currentTarget.getScreenCTM()?.inverse();
            if (!matrix) {
              return;
            }
            event.preventDefault();
            event.currentTarget.focus();
            const position = new DOMPoint(
              event.clientX,
              event.clientY
            ).matrixTransform(matrix);
            const inspect = space.current || event.altKey || event.button === 1;
            if (!inspect && locked) {
              return;
            }
            if (
              !inspect &&
              (position.x < 0 ||
                position.x > width ||
                position.y < 0 ||
                position.y > height)
            ) {
              return;
            }
            drag.current = {
              id: crypto.randomUUID(),
              start: { ...current.current },
              position,
              matrix,
              pan: inspect,
              view: viewRef.current,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
            if (!inspect) {
              const next = {
                x: Math.max(near.x, Math.min(far.x, position.x / width)),
                y: Math.max(near.y, Math.min(far.y, position.y / height)),
              };
              current.current = next;
              onChange(next, { id: drag.current.id, final: false });
            }
          }}
          onPointerMove={(event) => {
            const active = drag.current;
            if (!active) {
              return;
            }
            const position = new DOMPoint(
              event.clientX,
              event.clientY
            ).matrixTransform(active.matrix);
            if (active.pan) {
              const moved = {
                ...active.view,
                center: {
                  x:
                    active.view.center.x -
                    (position.x - active.position.x) / width,
                  y:
                    active.view.center.y -
                    (position.y - active.position.y) / height,
                },
              };
              setView(
                imageTransitionPointView(moved, moved.zoom, moved.center)
              );
            } else {
              const next = {
                x: Math.max(near.x, Math.min(far.x, position.x / width)),
                y: Math.max(near.y, Math.min(far.y, position.y / height)),
              };
              current.current = next;
              onChange(next, { id: active.id, final: false });
            }
          }}
          onPointerUp={(event) => {
            finish();
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          preserveAspectRatio="xMidYMid meet"
          ref={svg}
          role="application"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: This 2D editor supports arrow keys and equivalent numeric inputs.
          tabIndex={0}
          viewBox={`${(view.center.x - 0.5 / view.zoom) * width} ${(view.center.y - 0.5 / view.zoom) * height} ${width / view.zoom} ${height / view.zoom}`}
        >
          <title>{label} point</title>
          {size && (
            <>
              <image height={height} href={source.src} width={width} />
              {crop && (
                <g
                  data-slot="image-transition-frame-guide"
                  pointerEvents="none"
                >
                  <title>Camera framing before pixel deformation</title>
                  <polygon
                    className="fill-none stroke-black/80"
                    points={crop}
                    strokeWidth={markerRadius * 0.22}
                  />
                  <polygon
                    className="fill-none stroke-amber-300"
                    points={crop}
                    strokeDasharray={`${markerRadius * 0.4} ${markerRadius * 0.2}`}
                    strokeWidth={markerRadius * 0.08}
                  />
                </g>
              )}
              <ImageTransitionPointMarker
                label={label}
                labelBelow={pointViewY < 0.15}
                labelSide={pointViewX > 0.6 ? "left" : "right"}
                radius={markerRadius}
                x={point.x * width}
                y={point.y * height}
              />
            </>
          )}
        </svg>
        <AnimatePresence initial={false}>
          {size && (focused || dragging) && (
            <ImageTransitionPointDetail
              height={height}
              key="precision-detail"
              point={point}
              src={source.src}
              width={width}
            />
          )}
        </AnimatePresence>
      </div>
      <div className="flex flex-col gap-2">
        <SceneNumberField
          disabled={!size || near.x === far.x}
          label={`${label} X`}
          onChange={(x) => editNumber({ ...point, x: x / width })}
          onCommit={() => editNumber(current.current, true)}
          range={{ min: near.x * width, max: far.x * width }}
          step={0.1}
          unit="px"
          value={point.x * width}
        />
        <SceneNumberField
          disabled={!size || near.y === far.y}
          label={`${label} Y`}
          onChange={(y) => editNumber({ ...point, y: y / height })}
          onCommit={() => editNumber(current.current, true)}
          range={{ min: near.y * height, max: far.y * height }}
          step={0.1}
          unit="px"
          value={point.y * height}
        />
      </div>
      <p
        className="min-h-8 text-meta text-muted-foreground"
        role={error ? "alert" : undefined}
      >
        {error ??
          help ??
          "Click or drag. Wheel zooms; Alt-drag pans. Arrows: 1 px; Shift: 10 px. Escape cancels a drag."}
      </p>
    </section>
  );
}
