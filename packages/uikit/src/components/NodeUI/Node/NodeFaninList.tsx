import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import {
  ReorderList,
  ReorderRank,
  reorderControlClass,
} from "@/components/ReorderList";
import {
  Check,
  ChevronDown,
  Film,
  GripVertical,
  Image as ImageIcon,
  Pin,
  RefreshCw,
  X,
} from "@/icons";
import { cn } from "@/utils/cn";
import { NodeAction } from "./NodeAction";
import { NodeFaninTimeField } from "./NodeFaninTimeField";

/** One live wire on a fan-in socket, in rank order. */
export type NodeRowFaninInput = {
  /** The edge this row stands for. The React key, and what detach deletes. */
  edgeId: string;
  /** 1-based rank among the live wires on this handle. */
  index: number;
  label: string;
  /** Shown whole after the label, which shortens first ("Comp… · Original image"). */
  labelSuffix?: string;
  datatype: string;
  /** Reserve a stable preview slot while a reference source is still pending. */
  preview?: boolean;
  thumbnail?: string;
  durationSeconds?: number;
  resolvedRole?: string;
  resolvedCount?: number;
  pinned?: boolean;
  issue?: string;
  /** The source holds a different picture from the one this row took; pulls it. */
  refresh?: { onRefresh: () => void };
  roleMenu?: readonly {
    label: string;
    selected: boolean;
    onSelect: () => void;
  }[];
  /** The picture's moment in the clip, typed after the role: "Keyframe · 3.5 s". */
  time?: {
    seconds: number;
    /** Worked out, not saved on the wire: shown muted. */
    workedOut: boolean;
    maxSeconds: number;
    onChange: (seconds: number) => void;
    onCommit: () => void;
  };
};

export type NodeFaninListProps = {
  inputs: readonly NodeRowFaninInput[];
  /** 1-based ranks. Absent, the list draws no grip and cannot be reordered. */
  onReorder?: (from: number, to: number) => void;
  /** Absent, the list draws no detach control. Deleting is permanent. */
  onDetach?: (edgeId: string) => void;
  /** A run is in flight: the controls still render, disabled. */
  locked?: boolean;
};

/**
 * The ordered roster of wires landing on one fan-in socket. The dragging, the
 * spring and the keyboard live in `ReorderList`; this draws what a wire's row
 * holds.
 *
 * The list keeps no order of its own. Every crossing commits through
 * `onReorder` and the new order arrives back as new `inputs`, so what is on
 * screen is always what the edges say.
 */
export function NodeFaninList({
  inputs,
  onReorder,
  onDetach,
  locked,
}: NodeFaninListProps) {
  return (
    <ReorderList
      aria-label="Wired inputs in order"
      as="ol"
      className="flex flex-col gap-1"
      data-slot="node-row-fanin-list"
      getKey={(input) => input.edgeId}
      itemClassName={(input, row) =>
        cn(
          "flex items-center gap-1.5 rounded-field text-muted-foreground text-xs",
          // Held rows sit on the card's inset surface. No shadow and no
          // scale: the feedback that matters is the badge renumbering.
          row.held && "bg-glass-inset-bg",
          input.issue && "flex-wrap"
        )
      }
      items={inputs}
      locked={locked}
      onReorder={onReorder}
      renderItem={(input, row) => {
        return (
          <>
            {row.reorderable ? (
              <NodeAction
                aria-label={`Reorder ${input.label}, position ${input.index} of ${inputs.length}`}
                className={cn(
                  reorderControlClass(row),
                  "nodrag nopan",
                  row.gripProps.className
                )}
                disabled={row.gripProps.disabled}
                onKeyDown={row.gripProps.onKeyDown}
                onPointerDown={row.gripProps.onPointerDown}
                shape="inline"
              >
                <GripVertical aria-hidden />
              </NodeAction>
            ) : null}
            <ReorderRank rank={input.index} transition={row.transition} />
            {input.preview ? (
              <span
                aria-hidden
                className="grid size-8 shrink-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center rounded-sm bg-glass-inset-bg"
                data-slot="fanin-preview"
              >
                {input.thumbnail ? (
                  <img
                    alt=""
                    className="h-full w-full rounded-sm object-contain"
                    draggable={false}
                    height={32}
                    src={input.thumbnail}
                    width={32}
                  />
                ) : input.datatype === "video" ? (
                  <Film className="size-4" />
                ) : (
                  <ImageIcon className="size-4" />
                )}
              </span>
            ) : null}
            <span
              className={cn(
                "shrink-0 uppercase tracking-wide opacity-70",
                input.preview && "sr-only"
              )}
            >
              {input.datatype === "cameraPath" ? "Camera" : input.datatype}
              {input.resolvedCount === undefined || input.resolvedCount === 1
                ? ""
                : ` · ${input.resolvedCount}`}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "flex min-w-0",
                  // An output's name stays whole; the node's name gives way,
                  // down to nothing when the row is too narrow for both.
                  input.labelSuffix && "overflow-hidden"
                )}
              >
                <span
                  className="min-w-0 truncate"
                  title={
                    input.labelSuffix
                      ? `${input.label} · ${input.labelSuffix}`
                      : input.label
                  }
                >
                  {input.label}
                </span>
                {input.labelSuffix ? (
                  <span className="shrink-0 whitespace-nowrap pl-1">
                    {`· ${input.labelSuffix}`}
                  </span>
                ) : null}
              </div>
              {input.preview && input.datatype === "video" ? (
                <span className="block truncate text-meta tabular-nums">
                  {input.durationSeconds === undefined
                    ? "Duration pending"
                    : `${input.durationSeconds.toLocaleString("en-US", { maximumFractionDigits: 3 })} s`}
                </span>
              ) : null}
            </div>
            {input.roleMenu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild disabled={locked}>
                  <NodeAction
                    aria-label={`${input.label} input role`}
                    className="nodrag nopan shrink-0"
                    disabled={locked}
                    shape="text"
                  >
                    {input.pinned ? <Pin aria-label="Explicit role" /> : null}
                    {input.resolvedRole ?? "Automatic"}
                    <ChevronDown aria-hidden />
                  </NodeAction>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {input.roleMenu.map((item) => (
                    <DropdownMenuItem key={item.label} onSelect={item.onSelect}>
                      {item.selected ? (
                        <Check aria-hidden className="mr-1.5 size-3" />
                      ) : null}
                      {item.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : input.resolvedRole ? (
              <span className="shrink-0 text-meta">
                {input.resolvedRole}
                {input.pinned ? " · pinned" : ""}
              </span>
            ) : null}
            {input.time ? (
              <>
                <span aria-hidden className="shrink-0">
                  ·
                </span>
                <NodeFaninTimeField
                  disabled={locked}
                  label={input.label}
                  maxSeconds={input.time.maxSeconds}
                  onChange={input.time.onChange}
                  onCommit={input.time.onCommit}
                  seconds={input.time.seconds}
                  workedOut={input.time.workedOut}
                />
              </>
            ) : null}
            {input.refresh ? (
              <NodeAction
                aria-label={`Pull new picture from ${input.label}`}
                className="nodrag nopan shrink-0"
                disabled={locked}
                onClick={input.refresh.onRefresh}
                shape="inline"
              >
                <RefreshCw aria-hidden />
              </NodeAction>
            ) : null}
            {onDetach ? (
              <NodeAction
                aria-label={`Detach ${input.label}`}
                className={cn(
                  reorderControlClass({ held: false, dragging: row.dragging }),
                  "nodrag nopan"
                )}
                disabled={locked}
                onClick={() => onDetach(input.edgeId)}
                shape="inline"
                tone="danger"
              >
                <X aria-hidden />
              </NodeAction>
            ) : null}
            {input.issue ? (
              <span className="basis-full pl-8 text-destructive text-meta">
                {input.issue}
              </span>
            ) : null}
          </>
        );
      }}
    />
  );
}
