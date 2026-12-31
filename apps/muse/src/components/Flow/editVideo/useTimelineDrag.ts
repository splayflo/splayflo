import * as React from "react";
import { snapTimelineFrame } from "./snapTimelineFrame";
import type {
  ClipEdge,
  SelectedClip,
  TimelineCommand,
  TimelineEdit,
  TimelineModel,
} from "./types";
import type { useVideoEditor } from "./useVideoEditor";

type Gesture = {
  pointer: number;
  origin: number;
  playhead: number;
  unit: number;
  base: TimelineModel;
  selected?: SelectedClip;
  edge?: ClipEdge;
  last?: TimelineEdit;
  scroll?: number;
};
export function useTimelineDrag({
  editor,
  currentFrame,
  unit,
  snap,
  seek,
  command,
  cancelRef,
  focusClip,
}: {
  editor: ReturnType<typeof useVideoEditor>;
  currentFrame: () => number;
  unit: number;
  snap: boolean;
  seek: (frame: number) => void;
  command: TimelineCommand;
  cancelRef: React.RefObject<(() => boolean) | null>;
  focusClip: (selected: SelectedClip) => void;
}) {
  const { locked, base, cancel } = editor;
  const viewport = React.useRef<HTMLElement>(null);
  const ruler = React.useRef<HTMLButtonElement>(null);
  const gesture = React.useRef<Gesture | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const position = (clientX: number) =>
    clientX - (ruler.current?.getBoundingClientRect().left ?? 0);
  const finish = React.useCallback(() => {
    const held = gesture.current;
    if (!held) {
      return;
    }
    gesture.current = null;
    if (held.scroll !== undefined) {
      cancelAnimationFrame(held.scroll);
    }
    setDragging(false);
    if (viewport.current?.hasPointerCapture?.(held.pointer)) {
      viewport.current.releasePointerCapture(held.pointer);
    }
  }, []);
  const abort = React.useCallback(() => {
    const held = gesture.current;
    if (!held) {
      return false;
    }
    finish();
    cancel();
    seek(held.playhead);
    return true;
  }, [finish, cancel, seek]);
  React.useLayoutEffect(() => {
    cancelRef.current = abort;
    window.addEventListener("blur", abort);
    return () => {
      cancelRef.current = null;
      window.removeEventListener("blur", abort);
      if (gesture.current?.scroll !== undefined) {
        cancelAnimationFrame(gesture.current.scroll);
      }
    };
  }, [abort, cancelRef]);
  React.useLayoutEffect(() => {
    const held = gesture.current;
    if (held && (held.base !== base || (locked && held.selected))) {
      abort();
    }
  }, [abort, base, locked]);
  const press = (
    event: React.PointerEvent,
    selected?: SelectedClip,
    edge?: ClipEdge
  ) => {
    if (event.button !== 0 || gesture.current || !viewport.current) {
      return;
    }
    event.preventDefault();
    const origin = position(event.clientX);
    if (selected) {
      focusClip(selected);
    }
    const at = Math.max(0, Math.floor(origin / unit));
    if (selected && edge) {
      seek(
        edge === "start"
          ? selected.clip.start
          : selected.clip.start + selected.clip.length - 1
      );
    } else {
      seek(at);
    }
    viewport.current.focus({ preventScroll: true });
    if (locked && selected) {
      return;
    }
    gesture.current = {
      pointer: event.pointerId,
      origin,
      unit,
      base,
      selected,
      edge,
      playhead: currentFrame(),
    };
    viewport.current.setPointerCapture?.(event.pointerId);
    setDragging(true);
  };
  const update = (held: Gesture, x: number, y: number, altKey: boolean) => {
    const cursor = position(x);
    const { selected, edge } = held;
    if (!selected) {
      seek(Math.max(0, Math.floor(cursor / held.unit)));
      return;
    }
    if (locked || held.base !== base) {
      abort();
      return;
    }
    const { clip, id, kind } = selected;
    const delta = cursor - held.origin;
    const row = document
      .elementFromPoint?.(x, y)
      ?.closest("[data-timeline-kind]");
    const target =
      !edge && row?.getAttribute("data-timeline-kind") === kind
        ? Number(row.getAttribute("data-lane-index"))
        : selected.index;
    if (!held.last && Math.abs(delta) < 3 && target === selected.index) {
      return;
    }
    const at =
      clip.start +
      (edge === "end" ? clip.length : 0) +
      Math.round(delta / held.unit);
    const snapped = snapTimelineFrame(
      at,
      selected,
      edge,
      base,
      held.playhead,
      snap && !altKey ? Math.floor(7 / held.unit) : 0
    );
    const edit: TimelineEdit = edge
      ? { type: "trim", edge, id, frame: snapped }
      : { type: "move", index: target, id, start: snapped };
    if (held.last && JSON.stringify(held.last) === JSON.stringify(edit)) {
      return;
    }
    held.last = edit;
    command(kind, edit, true);
  };
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const held = gesture.current;
    const root = viewport.current,
      axis = ruler.current;
    if (!(held && root && axis) || held.pointer !== event.pointerId) {
      return;
    }
    if (held.scroll !== undefined) {
      cancelAnimationFrame(held.scroll);
    }
    const { clientX, clientY, altKey } = event;
    const bounds = root.getBoundingClientRect();
    const labelWidth = axis.offsetLeft;
    const left = bounds.left + labelWidth,
      top = bounds.top + axis.offsetHeight;
    const right = bounds.left + root.clientWidth,
      bottom = bounds.top + root.clientHeight;
    if (right <= left || bottom <= top) {
      update(held, clientX, clientY, altKey);
      return;
    }
    const x = Math.max(left, Math.min(clientX, right - 1));
    // A ripple trim can restore footage before the very first frame. Keep
    // the unbounded pointer delta even when the viewport can't scroll left.
    const dragX = held.edge ? clientX : x;
    const y = Math.max(top, Math.min(clientY, bottom - 1));
    update(held, dragX, y, altKey);
    // At the viewport edge keep the frame under the pointer moving, even
    // if the pointer stops. The fixed ruler and lane labels never scroll.
    const speed = (at: number, min: number, max: number) => {
      const zone = Math.min(32, (max - min) / 4);
      return (
        (Math.max(0, at - max + zone) - Math.max(0, min + zone - at)) / zone
      );
    };
    const dx = speed(x, left, right);
    const dy = held.selected && !held.edge ? speed(y, top, bottom) : 0;
    if (!(dx || dy)) {
      return;
    }
    let previous = performance.now();
    const scroll = (now: number) => {
      if (gesture.current !== held) {
        return;
      }
      const distance = Math.min(24, Math.max(1, (now - previous) * 0.8));
      previous = now;
      const beforeX = root.scrollLeft,
        beforeY = root.scrollTop;
      const max = axis.offsetWidth - (right - left);
      if (dx) {
        root.scrollLeft = Math.min(
          max,
          beforeX + Math.sign(dx) * Math.ceil(distance * Math.abs(dx))
        );
      }
      if (dy) {
        root.scrollTop =
          beforeY + Math.sign(dy) * Math.ceil(distance * Math.abs(dy));
      }
      if (root.scrollLeft === beforeX && root.scrollTop === beforeY) {
        return;
      }
      update(held, dragX, y, altKey);
      held.scroll = requestAnimationFrame(scroll);
    };
    held.scroll = requestAnimationFrame(scroll);
  };
  const release = (event: React.PointerEvent<HTMLElement>) => {
    const held = gesture.current;
    if (!held || event.pointerId !== held.pointer) {
      return;
    }
    finish();
    if (held.last && held.selected && !locked && held.base === base) {
      command(held.selected.kind, held.last);
    } else {
      cancel();
    }
  };
  return {
    viewport,
    ruler,
    press,
    position,
    dragging,
    handlers: {
      onPointerMove: move,
      onPointerUp: release,
      onPointerCancel: abort,
      onLostPointerCapture: abort,
    },
  };
}
