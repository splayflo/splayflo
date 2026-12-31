import type { ReactNode } from "react";
import { Skeleton, type SkeletonPace } from "@/components/NodeUI/Skeleton";
import { ImageOff, LoaderCircle, TriangleAlert } from "@/icons";
import { cn } from "@/utils/cn";
import type { StageStatusTone } from "./types";

const TONE_CLASSES = {
  idle: "border-glass-inset-border bg-glass-inset-bg text-muted-foreground",
  busy: "border-glass-inset-border bg-glass-inset-bg text-muted-foreground",
  warning:
    "border-badge-warning-border bg-badge-warning-bg text-badge-warning-text",
  danger:
    "border-badge-danger-border bg-badge-danger-bg text-badge-danger-text",
} satisfies Record<StageStatusTone, string>;

/** Warning and danger wait on the person, so their sky stands still. */
const TONE_PACES = {
  idle: "idle",
  busy: "busy",
  warning: "still",
  danger: "still",
} satisfies Record<StageStatusTone, SkeletonPace>;

const TONE_ICONS = {
  idle: null,
  busy: LoaderCircle,
  warning: TriangleAlert,
  danger: ImageOff,
} satisfies Record<StageStatusTone, typeof LoaderCircle | null>;

type StageStatusProps = {
  tone: StageStatusTone;
  /** A few words: what is going on. */
  title: ReactNode;
  /** One optional line under it: the numbers, or what to do. */
  detail?: ReactNode;
  /** Full-width placeholder with room for two overlaid input rows. */
  underConnections?: boolean;
};

/**
 * Stage placeholder shown until the stage can draw.
 * It fills the `StageFrame` cell it sits in; a message longer than a wide,
 * short frame grows the cell rather than spilling out of it.
 */
export function StageStatus({
  tone,
  title,
  detail,
  underConnections,
}: StageStatusProps) {
  const Icon = TONE_ICONS[tone];

  return (
    <div
      className={cn(
        "relative col-start-1 row-start-1 flex items-center justify-center",
        // Top inset and gap between rows total 30px, plus both control heights.
        underConnections
          ? "pt-[calc(2*var(--node-row-line)+1.875rem)]"
          : "rounded-media border",
        TONE_CLASSES[tone]
      )}
      data-slot="stage-status"
      data-tone={tone}
    >
      {/* The status owns the fill. Only the sky is clipped to its edges. */}
      <Skeleton
        className={cn(
          "absolute inset-0 bg-transparent",
          underConnections
            ? "rounded-none [clip-path:inset(0)]"
            : "rounded-media [clip-path:inset(0_round_var(--radius-media))]"
        )}
        pace={TONE_PACES[tone]}
      />
      <output
        aria-live="polite"
        className="relative flex max-w-xs flex-col items-center gap-1 px-6 py-4 text-center text-sm leading-relaxed"
      >
        {Icon && (
          <Icon
            aria-hidden
            className={cn(
              "mb-1 size-4 shrink-0",
              tone === "busy" && "animate-spin"
            )}
          />
        )}
        <span className="font-medium">{title}</span>
        {detail && <span className="text-meta">{detail}</span>}
      </output>
    </div>
  );
}
