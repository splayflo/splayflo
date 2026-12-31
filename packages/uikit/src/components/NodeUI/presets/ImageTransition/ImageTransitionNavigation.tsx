import { AnimatePresence } from "motion/react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import {
  ReorderList,
  ReorderRank,
  reorderControlClass,
} from "@/components/ReorderList";
import { ArrowRight, GripVertical, Trash2 } from "@/icons";
import { cn } from "@/utils/cn";
import type {
  ImageTransitionSegment,
  ImageTransitionSource,
} from "./ImageTransition.types";

export function ImageTransitionNavigation({
  ordered,
  sources,
  segments,
  selected,
  onChoose,
  onReorder,
  onDragStart,
  onDragEnd,
  onRemove,
}: {
  ordered: ImageTransitionSource[];
  sources: readonly ImageTransitionSource[];
  segments: ImageTransitionSegment[];
  selected: ImageTransitionSegment | null;
  onChoose: (segment: ImageTransitionSegment) => void;
  onReorder: (to: number, source: ImageTransitionSource) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onRemove?: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Sequence editing"
      className="flex min-w-0 flex-col gap-3.5"
    >
      <h3 className="font-medium text-sm">Sequence</h3>
      <ReorderList
        aria-label="Ordered images"
        className="flex flex-col gap-3.5"
        getKey={(source) => source.id}
        items={ordered}
        onDragEnd={onDragEnd}
        onDragStart={onDragStart}
        onReorder={(_from, to, source) => onReorder(to, source)}
        presence
        renderItem={(source, row) => {
          const image = segments.find(
            (segment) => segment.kind === "image" && segment.from === source.id
          );
          const connection = segments.find(
            (segment) =>
              segment.kind === "transition" && segment.from === source.id
          );
          const target = sources.find((item) => item.id === connection?.to);
          const active =
            selected?.kind === "image" && selected.from === source.id;
          const connectionActive =
            selected?.kind === "transition" &&
            selected.from === connection?.from &&
            selected.to === connection?.to;
          return (
            <div className="flex min-w-0 flex-col gap-3.5">
              <div
                className={cn(
                  "group flex min-w-0 flex-col gap-2 rounded-media border p-2 transition-colors",
                  active
                    ? "border-foreground/50 bg-glass-inset-bg"
                    : "border-border",
                  row.held && "bg-glass-inset-bg"
                )}
              >
                <div className="flex items-center gap-2">
                  <Node.Action
                    {...row.gripProps}
                    aria-label={`Reorder ${source.name}`}
                    shape="inline"
                  >
                    <GripVertical aria-hidden />
                  </Node.Action>
                  <ReorderRank rank={row.rank} transition={row.transition} />
                  <span className="flex-1 text-meta text-muted-foreground">
                    Image ·{" "}
                    {((image?.end ?? 0) - (image?.start ?? 0)).toFixed(1)} s
                  </span>
                  {onRemove && (
                    <Node.Action
                      aria-label={`Remove ${source.name}`}
                      className={reorderControlClass(row)}
                      onClick={() => onRemove(source.id)}
                      shape="inline"
                      tone="danger"
                    >
                      <Trash2 aria-hidden />
                    </Node.Action>
                  )}
                </div>
                <button
                  aria-label={`Edit ${source.name}`}
                  aria-pressed={active}
                  className="flex w-full min-w-0 items-center gap-2 text-left"
                  onClick={() => {
                    if (image) {
                      onChoose(image);
                    }
                  }}
                  title={source.name}
                  type="button"
                >
                  <img
                    alt=""
                    className="h-10 w-7 shrink-0 rounded-sm object-cover"
                    height={40}
                    src={source.src}
                    width={28}
                  />
                  <span className="min-w-0 break-words text-meta">
                    {source.name}
                  </span>
                </button>
              </div>
              <AnimatePresence initial={false}>
                {connection && (
                  <ExpandBlock
                    key={JSON.stringify([connection.from, connection.to])}
                    reveal="whole"
                  >
                    <button
                      aria-label={`Edit transition ${row.rank}: ${source.name} to ${target?.name ?? "image"}`}
                      aria-pressed={connectionActive}
                      className={cn(
                        "flex w-full min-w-0 flex-col gap-2 rounded-media border p-2 text-left transition-colors",
                        connectionActive
                          ? "border-foreground/50 bg-glass-inset-bg"
                          : "border-border hover:bg-glass-inset-bg"
                      )}
                      onClick={() => onChoose(connection)}
                      type="button"
                    >
                      <span className="flex w-full items-center justify-between gap-2 text-meta">
                        <span>
                          {row.rank === ordered.length
                            ? "Loop to first"
                            : `Transition ${row.rank}`}
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {(connection.end - connection.start).toFixed(1)} s
                        </span>
                      </span>
                      <span
                        className="flex w-full min-w-0 items-center gap-2 text-meta text-muted-foreground"
                        title={`${source.name} → ${target?.name}`}
                      >
                        <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {source.name} → {target?.name}
                        </span>
                      </span>
                    </button>
                  </ExpandBlock>
                )}
              </AnimatePresence>
            </div>
          );
        }}
      />
    </nav>
  );
}
