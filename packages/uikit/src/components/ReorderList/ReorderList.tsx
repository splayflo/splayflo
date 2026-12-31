import { AnimatePresence, animate, useMotionValue } from "motion/react";
import * as React from "react";
import {
  instantIfReduced,
  MOTION_PATTERNS,
  MOTION_SPRING,
  useMotionReduced,
} from "@/motion";
import { cn } from "@/utils/cn";
import { ReorderListItem } from "./ReorderListItem";
import { type ReorderGrab, reorderDragOffset } from "./reorderDragOffset";
import { reorderDragRank } from "./reorderDragRank";
import { reorderRowPitch } from "./reorderRowPitch";

/**
 * `motion/react` re-exports `framer-motion`, which publishes no `Transition`
 * type, so the two a list passes are named here instead.
 */
export type ReorderMotion =
  | { duration: number }
  | { type: "spring"; stiffness: number; damping: number };

/** What the grip control of a row needs; the row spreads it on its button. */
export type ReorderGripProps = {
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  disabled: boolean;
  /** Stops a touch scrolling the page, and shows the hand. */
  className: string;
};

/** What a row is told about itself and the drag in progress. */
export type ReorderRow = {
  /** 1-based position in the list as it is on screen. */
  rank: number;
  /** Rows in the list. */
  count: number;
  /** This row is the one being dragged. */
  held: boolean;
  /** Some row is being dragged. */
  dragging: boolean;
  /**
   * `onReorder` is set: the row draws a grip. While the list is `locked` the
   * grip is still drawn, disabled.
   */
  reorderable: boolean;
  /** The spring the rows move with, for anything in the row that should follow. */
  transition: ReorderMotion;
  gripProps: ReorderGripProps;
};

export type ReorderListProps<Item> = {
  /** In rank order, first on top. */
  items: readonly Item[];
  /** The React key, and what ties a row to the pointer across a reorder. */
  getKey: (item: Item) => string;
  /**
   * 1-based ranks, and the item being moved. Called once per crossing during a
   * drag, and once per key press. Absent, the list cannot be reordered and rows
   * get no grip.
   *
   * Look the item up by the third argument, not by `from`: during a drag the
   * list asks for ranks faster than the owner may render them, so the row at
   * `from` in your own copy can be a neighbour.
   */
  onReorder?: (from: number, to: number, item: Item) => void;
  /** A pointer drag began / ended (a key press is neither). */
  onDragStart?: () => void;
  onDragEnd?: () => void;
  /** The controls still render, disabled. */
  locked?: boolean;
  renderItem: (item: Item, row: ReorderRow) => React.ReactNode;
  itemClassName?: (item: Item, row: ReorderRow) => string | undefined;
  as?: "ol" | "ul";
  className?: string;
  /** Reveal inserted/removed rows on the catalog's expand pattern. */
  presence?: boolean;
  "aria-label"?: string;
  "data-slot"?: string;
};

/** A live grab: what the pointer fixed, plus what the drag has asked for. */
type DragState = ReorderGrab & {
  pointerId: number;
  /** The last rank asked for through `onReorder`, which may not be on screen. */
  committedRank: number;
};

/**
 * A vertical list whose rows can be dragged into a new order, or moved with the
 * arrow keys from their grip.
 *
 * Rows are keyed by `getKey`, never by rank: React then moves the same element
 * on a reorder, so the focus on a grip survives the change.
 *
 * The list keeps no order of its own. Every crossing commits through
 * `onReorder` and the new order arrives back as new `items`, so what is on
 * screen is always what the owner says. The held row follows the pointer; its
 * neighbours slide out of the way on a spring; on release the row settles into
 * its slot.
 */
export function ReorderList<Item>({
  items,
  getKey,
  onReorder,
  onDragStart,
  onDragEnd,
  locked,
  renderItem,
  itemClassName,
  as: Tag = "ol",
  className,
  presence = false,
  "aria-label": ariaLabel,
  "data-slot": dataSlot,
}: ReorderListProps<Item>) {
  // The `settle` spring, the one `NodeRunSplit` moves with, so one feel serves
  // the card. Under reduce motion the provider makes it instant for the rows
  // and their layout; the drop below is imperative and reads the setting itself.
  const transition: ReorderMotion = MOTION_SPRING.settle;
  const reduced = useMotionReduced();
  const dragRef = React.useRef<DragState | null>(null);
  // Which row is held. UI state only — the order itself always lives with the
  // owner, so this cannot drift from what it resolves.
  const [heldKey, setHeldKey] = React.useState<string | null>(null);
  const canReorder = onReorder !== undefined && locked !== true;
  // How far the grabbed row sits from the slot it currently occupies, in local
  // pixels. The row renders at slot + this, so it stays under the pointer while
  // the ranks change beneath it.
  const grabOffset = useMotionValue(0);
  // The row that owns `grabOffset`. It outlives the grab by the length of the
  // release spring, so the row keeps its offset while it settles into its slot.
  const [anchorKey, setAnchorKey] = React.useState<string | null>(null);
  // The window listeners below are bound once per drag, so they read the live
  // list through refs rather than closing over the render that bound them.
  const reorderRef = React.useRef(onReorder);
  reorderRef.current = onReorder;
  const heldItemRef = React.useRef<Item | null>(null);
  const dragEndRef = React.useRef(onDragEnd);
  dragEndRef.current = onDragEnd;
  const countRef = React.useRef(items.length);
  countRef.current = items.length;
  // The last position the pointer reported, and the rank the grabbed row holds
  // in the list *on screen* — which trails the rank the drag has asked for.
  const pointerYRef = React.useRef(0);
  const renderedRank = items.findIndex((item) => getKey(item) === anchorKey);
  const renderedRankRef = React.useRef(0);
  renderedRankRef.current = renderedRank + 1;

  /**
   * Place the grabbed row under the pointer.
   *
   * The row renders at its slot plus this offset, so the offset has to be
   * measured against the slot the browser is painting, never against the rank
   * the drag last asked for. `onReorder` only *requests* a rank: the owner
   * changes, the list re-renders, and the row's slot moves one or more frames
   * later. Taking a pitch off the offset at request time moved the row a whole
   * rank the wrong way until the slot caught up — on a short list that read as
   * the row jumping to the top of the list and back.
   */
  const syncOffset = React.useCallback(() => {
    const drag = dragRef.current;
    if (drag === null) {
      return;
    }
    grabOffset.set(
      reorderDragOffset(drag, pointerYRef.current, renderedRankRef.current)
    );
  }, [grabOffset]);

  // The commit that moves the slot and the offset that compensates for it land
  // in the same paint, so the row never renders at a slot the offset has
  // already discounted.
  React.useLayoutEffect(syncOffset, [syncOffset, renderedRank]);

  const startDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    rank: number,
    key: string
  ) => {
    if (!canReorder) {
      return;
    }
    const row = event.currentTarget.closest("li");
    const metrics = row === null ? null : reorderRowPitch(row);
    if (metrics === null || metrics.pitch === 0) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      grabRank: rank,
      grabY: event.clientY,
      committedRank: rank,
      pitch: metrics.pitch,
      scale: metrics.scale,
      count: items.length,
    };
    pointerYRef.current = event.clientY;
    renderedRankRef.current = rank;
    grabOffset.set(0);
    setAnchorKey(key);
    setHeldKey(key);
    heldItemRef.current = items.find((item) => getKey(item) === key) ?? null;
    onDragStart?.();
    // `preventDefault` keeps a drag across the labels from selecting text, but
    // it also suppresses the focus a press normally confers. Focus follows the
    // grabbed row, so the arrow keys work straight after a mouse grab.
    event.preventDefault();
    event.currentTarget.focus();
  };

  /**
   * The rest of the drag rides `window`, not the grip.
   *
   * A reorder re-inserts the held row's `li` to change its position among its
   * siblings, and re-inserting an element releases the pointer capture it
   * holds. The grip therefore stopped receiving the pointer after the first
   * crossing: the remaining moves went to whatever sat under the cursor, so a
   * neighbouring grip drove the held row's rank and the grab never ended.
   * A listener on `window` is indifferent to where the row moves to.
   */
  React.useEffect(() => {
    if (heldKey === null) {
      return;
    }
    const continueDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      const reorder = reorderRef.current;
      if (!(drag && reorder) || drag.pointerId !== event.pointerId) {
        return;
      }
      pointerYRef.current = event.clientY;
      const wanted = reorderDragRank(drag, event.clientY);
      const held = heldItemRef.current;
      if (wanted !== drag.committedRank && held !== null) {
        reorder(drag.committedRank, wanted, held);
        dragRef.current = { ...drag, committedRank: wanted };
      }
      syncOffset();
    };
    const endDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (drag?.pointerId !== event.pointerId) {
        return;
      }
      dragRef.current = null;
      heldItemRef.current = null;
      setHeldKey(null);
      dragEndRef.current?.();
      // The row is already in its final slot; only the hand's offset is left to
      // give back. Hold the anchor until it lands, or the offset would vanish
      // in one frame and undo the continuity the drag just earned. `velocity`
      // starts the spring from rest: inheriting the hand's would throw the row
      // past the slot it was dropped on before pulling it back.
      const settle = animate(grabOffset, 0, {
        ...instantIfReduced(transition, reduced),
        velocity: 0,
      });
      settle.then(() => setAnchorKey(null));
    };
    window.addEventListener("pointermove", continueDrag);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointermove", continueDrag);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, [heldKey, grabOffset, syncOffset, transition, reduced]);

  const stepWithKey = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    rank: number,
    item: Item
  ) => {
    if (!(canReorder && onReorder)) {
      return;
    }
    let next = rank;
    if (event.key === "ArrowUp") {
      next = rank - 1;
    } else if (event.key === "ArrowDown") {
      next = rank + 1;
    } else {
      return;
    }
    // The grip owns both arrow keys, whether or not the rank can move. A parent
    // that listens for arrows (React Flow's node wrapper nudges the selected node
    // by a pixel and overwrites its aria-live message) must not see them.
    event.preventDefault();
    event.stopPropagation();
    if (next < 1 || next > items.length) {
      return;
    }
    onReorder(rank, next, item);
  };

  // What the rows animate for. Without it `motion` marks the layout dirty on
  // every render of the list, so any render that finds the list somewhere else
  // on screen — a canvas restoring its viewport on load is the one that shows —
  // springs the rows in from wherever the list used to be. The list has exactly
  // one layout change worth animating, and this is it.
  const orderKey = items.map(getKey).join(" ");
  const dragging = heldKey !== null;

  return (
    <Tag
      aria-label={ariaLabel}
      className={className}
      data-reordering={dragging ? "true" : undefined}
      data-slot={dataSlot}
    >
      <AnimatePresence initial={false}>
        {items.map((item, position) => {
          const key = getKey(item);
          const held = heldKey === key;
          const rank = position + 1;
          const row: ReorderRow = {
            rank,
            count: items.length,
            held,
            dragging,
            reorderable: onReorder !== undefined,
            transition,
            gripProps: {
              onPointerDown: (event) => startDrag(event, rank, key),
              onKeyDown: (event) => stepWithKey(event, rank, item),
              disabled: locked === true,
              className: cn(
                "touch-none",
                held ? "cursor-grabbing" : "cursor-grab"
              ),
            },
          };
          return (
            <ReorderListItem
              {...(presence ? MOTION_PATTERNS.expand : {})}
              className={cn("group/reorder-row", itemClassName?.(item, row))}
              data-dragging={held ? "true" : undefined}
              key={key}
              // The grabbed row takes its new slot at once. Springing it there as
              // well would fight `grabOffset`, which drops by a whole pitch in the
              // same frame, and the row would swim away from the pointer and back.
              // Its neighbours are the ones that animate the crossing.
              layout={held ? false : "position"}
              layoutDependency={orderKey}
              style={
                anchorKey === key ? { y: grabOffset, zIndex: 1 } : undefined
              }
              transition={transition}
            >
              {renderItem(item, row)}
            </ReorderListItem>
          );
        })}
      </AnimatePresence>
    </Tag>
  );
}
