import * as React from "react";
import { TriangleAlert } from "@/icons";
import { cn } from "@/utils/cn";
import { Button } from "../../Button";
import { Popover, PopoverContent, PopoverTrigger } from "../../Popover";
import { NODE_BODY_PAD_X_CLASS, NODE_SHELL_PAD_Y_CLASS } from "./Node.tokens";
import { NodeRunSplit } from "./NodeRunSplit";

export type NodeRunFooterProps = {
  lastRunAt?: number | null;
  isRunning: boolean;
  canRun: boolean;
  /** Reserves an inline help icon. Pass an empty string when all inputs are ready. */
  disabledReason?: string | undefined;
  onRun: () => void;
  /** When provided and isRunning, a Stop button replaces the Run button. */
  onStop?: () => void;
  stopLabel?: string;
  onView?: () => void;
  runLabel?: string;
  runningLabel?: string;
  viewLabel?: string;
  /** Replaces the last-run-timestamp fallback when provided. */
  leading?: React.ReactNode;
  /** Group output actions beside Run when the footer serves as an export bar. */
  align?: "split" | "end";
  /** Enables the run split-button. This, onRunCountChange and runCountMax are all required to opt in. */
  runCount?: number;
  onRunCountChange?: (next: number) => void;
  runCountMax?: number;
  /** Lowest count the stepper allows. Defaults to 1. */
  runCountMin?: number;
  /** Caveat shown as the count's tooltip, e.g. a fixed-seed warning. */
  runCountHint?: string;
  /**
   * Batch progress. Drawn as a determinate bar on the footer's top edge — the
   * one place on the node that costs no horizontal room, so nothing in the
   * footer reflows when a batch starts. Omit when no batch is running.
   */
  runProgress?: {
    completed: number;
    failed: number;
    unresolved: number;
    total: number;
  };
  className?: string;
};

function formatRunTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString();
}

export const NodeRunFooter = React.forwardRef<
  HTMLDivElement,
  NodeRunFooterProps
>(function NodeRunFooter(
  {
    lastRunAt,
    isRunning,
    canRun,
    disabledReason,
    onRun,
    onStop,
    stopLabel = "Stop",
    onView,
    runLabel = "Run",
    runningLabel = "Running…",
    viewLabel = "View",
    leading,
    align = "split",
    runCount,
    onRunCountChange,
    runCountMax,
    runCountMin = 1,
    runCountHint,
    runProgress,
    className,
  },
  ref
) {
  const splitDisabled =
    runCount === undefined ||
    onRunCountChange === undefined ||
    runCountMax === undefined;
  const reason = canRun || isRunning ? undefined : disabledReason || undefined;
  const [reasonOpen, setReasonOpen] = React.useState(false);
  const [lastOpenReason, setLastOpenReason] = React.useState("");
  if (reasonOpen && !reason) {
    setReasonOpen(false);
  }
  const liveProgressLabel = runProgress
    ? `${runProgress.completed + runProgress.failed}/${runProgress.total}`
    : null;
  // "Running" turns on at the click, while the batch's progress arrives only
  // once its ledger is saved, and clears a frame before running turns off.
  // Holding the last count keeps the running face from flashing an older
  // label at either end of the batch.
  const [heldProgressLabel, setHeldProgressLabel] = React.useState<
    string | null
  >(null);
  if (liveProgressLabel !== null && liveProgressLabel !== heldProgressLabel) {
    setHeldProgressLabel(liveProgressLabel);
  }
  if (!isRunning && heldProgressLabel !== null) {
    setHeldProgressLabel(null);
  }

  function renderRunControls() {
    if (splitDisabled) {
      if (isRunning && onStop) {
        return (
          <Button onClick={onStop} size="xs" variant="outline">
            {stopLabel}
          </Button>
        );
      }
      return (
        <Button
          aria-description={reason}
          disabled={isRunning || !canRun}
          onClick={onRun}
          size="xs"
        >
          {isRunning ? runningLabel : runLabel}
        </Button>
      );
    }

    return (
      <NodeRunSplit
        count={runCount}
        disabled={isRunning || !canRun}
        disabledReason={reason}
        // The idle label never changes: it stays mounted under the running
        // face and defines the control's width, so the box never resizes.
        label={runLabel}
        max={runCountMax}
        min={runCountMin}
        onCountChange={onRunCountChange}
        onRun={onRun}
        {...(runCountHint === undefined ? {} : { countHint: runCountHint })}
        // The running face slides in the moment the node runs, whatever the
        // count, and shows 0/N until the batch reports its first count.
        {...(isRunning
          ? {
              progressLabel:
                liveProgressLabel ?? heldProgressLabel ?? `0/${runCount}`,
            }
          : {})}
        // Stop rides inside the split, taking the stepper's place: a separate
        // button would appear beside the control and shove it sideways.
        {...(isRunning && onStop ? { onStop, stopLabel } : {})}
      />
    );
  }

  return (
    <div
      className={cn(
        "relative flex items-center gap-2 border-glass-inset-border border-t",
        align === "end" ? "justify-end" : "justify-between",
        NODE_SHELL_PAD_Y_CLASS,
        NODE_BODY_PAD_X_CLASS,
        className
      )}
      data-slot="node-run-footer"
      ref={ref}
    >
      {runProgress ? (
        <progress
          className={cn(
            // Sits on the footer's top rule, spanning the node's full width.
            "absolute -top-0.5 left-1/2 h-0.5 w-full -translate-x-1/2 appearance-none border-none bg-transparent",
            "[&::-webkit-progress-bar]:bg-transparent",
            // The fill moves on the `progress` pattern in both engines.
            "[&::-webkit-progress-value]:transition-[width] [&::-webkit-progress-value]:duration-(--motion-progress) [&::-webkit-progress-value]:ease-move",
            "[&::-moz-progress-bar]:transition-[width] [&::-moz-progress-bar]:duration-(--motion-progress) [&::-moz-progress-bar]:ease-move",
            runProgress.failed > 0 || runProgress.unresolved > 0
              ? "[&::-moz-progress-bar]:bg-badge-danger-border [&::-webkit-progress-value]:bg-badge-danger-border"
              : "[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary"
          )}
          data-slot="node-run-progress"
          max={runProgress.total}
          value={
            runProgress.completed + runProgress.failed + runProgress.unresolved
          }
        />
      ) : null}

      {leading ??
        (lastRunAt ? (
          <span className="text-muted-foreground text-xs">
            {`Last run ${formatRunTime(lastRunAt)}`}
          </span>
        ) : null)}

      <div
        className={cn(
          "flex items-center gap-2",
          align === "split" && "ml-auto"
        )}
      >
        {onView ? (
          <Button onClick={onView} size="xs" variant="outline">
            {viewLabel}
          </Button>
        ) : null}
        {disabledReason !== undefined && (
          <Popover
            onOpenChange={(open) => {
              if (open && reason) {
                setLastOpenReason(reason);
              }
              setReasonOpen(open && !!reason);
            }}
            open={reasonOpen}
          >
            <PopoverTrigger asChild>
              <Button
                aria-hidden={!reason}
                aria-label="Why Run is disabled"
                className={cn(
                  "nodrag nopan w-6 shrink-0 p-0 text-badge-warning-text",
                  !reason && "disabled:opacity-0"
                )}
                disabled={!reason}
                size="xs"
                title={reason}
                type="button"
                variant="plain"
              >
                <TriangleAlert aria-hidden="true" className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              aria-label="Why Run is disabled"
              className="w-max max-w-64 px-2.5 py-1.5 text-xs"
              side="top"
            >
              {reason ?? lastOpenReason}
            </PopoverContent>
          </Popover>
        )}
        {renderRunControls()}
      </div>
    </div>
  );
});

NodeRunFooter.displayName = "NodeRunFooter";
