import { cn } from "@splayflo/uikit";
import { motion } from "motion/react";
import * as React from "react";
import type { getPictureHandle } from "./getPictureHandle";
import type { TimelineCommand } from "./types";
import type { EditorProps, useVideoEditor } from "./useVideoEditor";

type Drag = {
  pointer: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  roomX: number;
  roomY: number;
};

/** Match the exact fitted picture inside the object-contain canvas. The
 * preview dimensions include letterboxing, which isn't movable picture area. */
export function PicturePositioner({
  editor,
  handle,
  settings,
  command,
  canvas,
}: {
  editor: ReturnType<typeof useVideoEditor>;
  handle: NonNullable<ReturnType<typeof getPictureHandle>>;
  settings: EditorProps;
  command: TimelineCommand;
  canvas: React.RefObject<HTMLCanvasElement | null>;
}) {
  const { clip, at, rect, regions } = handle;
  const { sources, clips } = settings;
  const { width, height } = sources;
  const [area, update] = React.useState({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) {
      return;
    }
    const measure = () =>
      update({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvas]);
  const ratio = Math.min(area.width / width, area.height / height);
  const size = { width: width * ratio, height: height * ratio };
  const active = React.useRef<Drag | null>(null);
  const [held, setHeld] = React.useState(false);
  const { base, cancel } = editor;
  const abort = React.useCallback(() => {
    if (!active.current) {
      return;
    }
    active.current = null;
    setHeld(false);
    cancel();
  }, [cancel]);
  React.useLayoutEffect(() => {
    abort();
    window.addEventListener("blur", abort);
    return () => {
      window.removeEventListener("blur", abort);
      if (active.current) {
        cancel();
      }
    };
  }, [abort, cancel, base, area]);
  // Keep pointer capture while a drag passes behind an opaque layer.
  if (!(ratio && (held || regions.length))) {
    return null;
  }
  const path = regions
    .map(
      ({ left, top, right, bottom }) =>
        `M${left * ratio} ${top * ratio} H${right * ratio} V${bottom * ratio} H${left * ratio} Z`
    )
    .join(" ");
  const position = (x: number, y: number, preview: boolean) =>
    command("video", { id: clip.id, type: "position", x, y }, preview);
  const move = (event: React.PointerEvent, preview: boolean) => {
    const drag = active.current;
    if (!drag || drag.pointer !== event.pointerId) {
      return;
    }
    const dx = drag.roomX >= 1 ? (event.clientX - drag.startX) / drag.roomX : 0;
    const dy = drag.roomY >= 1 ? (event.clientY - drag.startY) / drag.roomY : 0;
    if (!preview) {
      active.current = null;
      setHeld(false);
    }
    position(drag.x + dx, drag.y + dy, preview);
  };
  return (
    <motion.button
      aria-label={`Position ${clips[at].label} in preview`}
      className={cn(
        "absolute top-0 left-0 touch-none rounded-sm ring-white/90 ring-inset transition-shadow hover:ring-1 focus-visible:ring-2",
        held && "ring-1"
      )}
      data-draggable=""
      data-dragging={held ? "" : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && active.current) {
          event.preventDefault();
          abort();
          return;
        }
        const amount = event.shiftKey ? 0.1 : 0.01;
        const dx =
          Number(event.key === "ArrowRight") -
          Number(event.key === "ArrowLeft");
        const dy =
          Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (!(dx || dy)) {
          return;
        }
        event.preventDefault();
        position(
          clip.x + (rect.roomX >= 1 ? dx * amount : 0),
          clip.y + (rect.roomY >= 1 ? dy * amount : 0),
          false
        );
      }}
      onLostPointerCapture={abort}
      onPointerCancel={abort}
      onPointerDown={(event) => {
        if (event.button !== 0 || active.current) {
          return;
        }
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        active.current = {
          pointer: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          x: clip.x,
          y: clip.y,
          roomX: rect.roomX * ratio,
          roomY: rect.roomY * ratio,
        };
        setHeld(true);
      }}
      onPointerMove={(event) => move(event, true)}
      onPointerUp={(event) => move(event, false)}
      style={{
        x: (area.width - size.width) / 2 + rect.x * ratio,
        y: (area.height - size.height) / 2 + rect.y * ratio,
        width: rect.width * ratio,
        height: rect.height * ratio,
        clipPath: path ? `path("${path}")` : "inset(50%)",
      }}
      title="Drag to position · arrow keys for fine adjustments"
      type="button"
    />
  );
}
