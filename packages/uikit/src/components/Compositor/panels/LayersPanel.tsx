import * as React from "react";
import { memo } from "react";
import type {
  CompositionAction,
  CompositionImage,
  CompositionScene,
  CompositorSelection,
} from "@/components/Compositor/types";
import { flattenNote } from "@/components/Compositor/utils/flattenNote";
import { layerLabel } from "@/components/Compositor/utils/layerLabel";
import { listedMarks } from "@/components/Compositor/utils/listedMarks";
import { markRowLabel } from "@/components/Compositor/utils/markRowLabel";
import { toggleSelection } from "@/components/Compositor/utils/toggleSelection";
import { NodeAction } from "@/components/NodeUI/Node";
import {
  ReorderList,
  ReorderRank,
  reorderControlClass,
} from "@/components/ReorderList";
import { TooltipProvider } from "@/components/Tooltip";
import { Eye, EyeOff, GripVertical } from "@/icons";
import { cn } from "@/utils/cn";
import { HoverName } from "./HoverName";
import { useGestureSender } from "./useGestureSender";

export type LayersPanelProps = {
  scene: CompositionScene;
  images: readonly CompositionImage[];
  selection: CompositorSelection;
  onSelect: (selection: CompositorSelection) => void;
  onAction: (action: CompositionAction) => void;
  readOnly: boolean;
};

type Row = {
  kind: "layer" | "mark";
  id: string;
  label: string;
  hidden: boolean;
  /** The mark's number in Directions and on its tag; absent when it has none. */
  number?: number;
  /** A mark with a note, shown, with nothing inside the frame: it has no number for that reason. */
  outside: boolean;
};

/**
 * One stack, top of the stack first. Its rows are the nodes' rows: a grip, a
 * numbered badge, the name, and controls that show on hover. They drag into a
 * new order with the same list the nodes use; a drag is one gesture, so the
 * owner can fold all its crossings into one undo step, and a key press is a
 * step of its own.
 */
function Stack({
  title,
  kind,
  rows,
  selection,
  readOnly,
  onSelect,
  onAction,
}: {
  title: string;
  kind: Row["kind"];
  rows: readonly Row[];
  selection: CompositorSelection;
  readOnly: boolean;
  onSelect: (selection: CompositorSelection) => void;
  onAction: (action: CompositionAction) => void;
}) {
  const gesture = useGestureSender(onAction);
  const dragging = React.useRef(false);
  const isSelected = (row: Row) =>
    kind === "layer"
      ? selection.layerIds.includes(row.id)
      : selection.markIds.includes(row.id);

  return (
    <ReorderList
      aria-label={title}
      as="ul"
      getKey={(row) => row.id}
      itemClassName={(row, state) =>
        cn(
          // The nodes' row text: 12px, muted. The selected row reads at full strength.
          "flex items-center gap-1.5 rounded-field px-2 py-1 text-muted-foreground text-xs",
          isSelected(row) && "bg-accent text-foreground",
          // Held rows sit on the inset surface, flat, as the nodes' do.
          state.held && "bg-glass-inset-bg"
        )
      }
      items={rows}
      locked={readOnly}
      onDragEnd={() => {
        dragging.current = false;
        gesture.finish();
      }}
      onDragStart={() => {
        dragging.current = true;
      }}
      onReorder={(_from, to, row) => {
        // The list shows the top of the stack first; the scene counts from the
        // bottom.
        const action: CompositionAction = {
          type: kind === "layer" ? "layer.reorder" : "mark.reorder",
          id: row.id,
          toIndex: rows.length - to,
        };
        if (dragging.current) {
          gesture.change(action);
        } else {
          onAction(action);
        }
      }}
      renderItem={(row, state) => (
        <>
          {state.reorderable ? (
            <NodeAction
              aria-label={`Reorder ${row.label}${row.number === undefined ? "" : `, tag ${row.number}`}`}
              className={cn(
                reorderControlClass({ ...state, rest: "muted" }),
                state.gripProps.className
              )}
              disabled={state.gripProps.disabled}
              onKeyDown={state.gripProps.onKeyDown}
              onPointerDown={state.gripProps.onPointerDown}
              shape="inline"
            >
              <GripVertical aria-hidden />
            </NodeAction>
          ) : null}
          {row.number === undefined ? null : (
            <ReorderRank rank={row.number} transition={state.transition} />
          )}
          {row.outside ? (
            // The number's slot, same height and surface as `ReorderRank`, one
            // line tall: the list's drag maths assumes every row has one pitch.
            <HoverName name="Outside the frame">
              <span className="inline-flex h-4 shrink-0 items-center whitespace-nowrap rounded-full border border-glass-inset-border bg-glass-inset-bg px-1.5 text-[0.625rem] leading-none">
                Outside<span className="sr-only"> the frame</span>
              </span>
            </HoverName>
          ) : null}
          <button
            aria-pressed={isSelected(row)}
            className={cn(
              "min-w-0 flex-1 truncate text-left",
              row.hidden && "opacity-60"
            )}
            onClick={(event) =>
              onSelect(
                event.shiftKey
                  ? toggleSelection(selection, kind, row.id)
                  : kind === "layer"
                    ? { layerIds: [row.id], markIds: [] }
                    : { layerIds: [], markIds: [row.id] }
              )
            }
            type="button"
          >
            {row.label}
          </button>
          <NodeAction
            aria-label={row.hidden ? `Show ${row.label}` : `Hide ${row.label}`}
            // A hidden item keeps its eye in sight: that is its state.
            className={
              row.hidden
                ? undefined
                : reorderControlClass({ ...state, rest: "muted" })
            }
            disabled={readOnly}
            onClick={() =>
              onAction({
                type: kind === "layer" ? "layer.update" : "mark.update",
                id: row.id,
                patch: { hidden: !row.hidden },
              })
            }
            shape="inline"
          >
            {row.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </NodeAction>
        </>
      )}
    />
  );
}

/**
 * What the rows show of the scene: which layers there are and whether each is
 * hidden, and the marks (whose tag numbers depend on their notes, whether they
 * are shown, whether they are inside the frame, and the order they were
 * added). A layer moving, resizing or being colour-adjusted shows nowhere in
 * the list, so those edits - a slider tick is one - must not re-render it.
 */
export function layersPanelPropsEqual(
  previous: LayersPanelProps,
  next: LayersPanelProps
): boolean {
  const before = previous.scene;
  const after = next.scene;
  return (
    previous.images === next.images &&
    previous.selection === next.selection &&
    previous.readOnly === next.readOnly &&
    previous.onSelect === next.onSelect &&
    previous.onAction === next.onAction &&
    before.marks === after.marks &&
    before.frame === after.frame &&
    before.layers.length === after.layers.length &&
    before.layers.every((layer, index) => {
      const other = after.layers[index];
      return (
        other !== undefined &&
        other.id === layer.id &&
        other.hidden === layer.hidden
      );
    })
  );
}

export const LayersPanel = memo(function LayersPanel({
  scene,
  images,
  selection,
  onSelect,
  onAction,
  readOnly,
}: LayersPanelProps) {
  const numbers = new Map(
    listedMarks(scene).map(({ mark, number }) => [mark.id, number])
  );
  const markRows: Row[] = scene.marks
    .map((mark): Row => {
      const number = numbers.get(mark.id);
      return {
        kind: "mark",
        id: mark.id,
        label: markRowLabel(mark),
        hidden: mark.hidden,
        number,
        // A shown mark with a note that is unlisted is unlisted only because
        // nothing of it is inside the frame.
        outside:
          number === undefined && !mark.hidden && flattenNote(mark.note) !== "",
      };
    })
    .reverse();
  const layerRows: Row[] = scene.layers
    .map(
      (layer): Row => ({
        kind: "layer",
        id: layer.id,
        label: layerLabel(layer.id, images),
        hidden: layer.hidden,
        outside: false,
      })
    )
    .reverse();

  return (
    <TooltipProvider>
      <aside
        aria-label="Layers"
        className="flex min-h-0 flex-col gap-2 overflow-y-auto border-glass-inset-border border-r p-3"
      >
        <h3 className="text-muted-foreground text-xs">Marks</h3>
        {markRows.length > 0 ? (
          <Stack
            kind="mark"
            onAction={onAction}
            onSelect={onSelect}
            readOnly={readOnly}
            rows={markRows}
            selection={selection}
            title="Marks"
          />
        ) : (
          <p className="text-muted-foreground text-xs">No marks yet.</p>
        )}
        <h3 className="text-muted-foreground text-xs">Images</h3>
        {layerRows.length > 0 ? (
          <Stack
            kind="layer"
            onAction={onAction}
            onSelect={onSelect}
            readOnly={readOnly}
            rows={layerRows}
            selection={selection}
            title="Images"
          />
        ) : (
          <p className="text-muted-foreground text-xs">No images wired.</p>
        )}
      </aside>
    </TooltipProvider>
  );
}, layersPanelPropsEqual);
