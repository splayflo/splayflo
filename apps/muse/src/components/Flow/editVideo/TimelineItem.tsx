import { cn } from "@splayflo/uikit";
import { VolumeX } from "@splayflo/uikit/icons";
import { motion } from "motion/react";
import * as React from "react";
import { ClipArtwork } from "./ClipArtwork";
import type {
  ClipEdge,
  SelectedClip,
  TimelineArt,
  TimelineClip,
} from "./types";

export const TimelineItem = React.memo(function TimelineItem({
  clip,
  name,
  width,
  x,
  viewStart,
  viewEnd,
  selected,
  locked,
  muted,
  hidden,
  art,
  index,
  actions,
}: {
  clip: TimelineClip;
  name: string;
  width: number;
  x: number;
  viewStart: number;
  viewEnd: number;
  selected: boolean;
  locked: boolean;
  muted: boolean;
  hidden: boolean;
  art?: TimelineArt;
  index: number;
  actions: React.RefObject<{
    press: (
      event: React.PointerEvent,
      selected: SelectedClip,
      edge?: ClipEdge
    ) => void;
    activate: (selected: SelectedClip) => void;
  }>;
}) {
  const video = "edgeId" in clip;
  const info: SelectedClip = {
    kind: video ? "video" : "audio",
    id: clip.id,
    index,
    clip,
  };
  const quiet = muted || clip.muted || !clip.volume;
  const grips = selected && !locked && width >= 30;
  const grip = grips ? Math.min(11, Math.floor(width / 4)) : 0;
  // The slot is inset by the clip gap plus the button's 2px padding.
  const fullWidth = Math.max(0, width - 6);
  const inset = Math.max(0, viewStart - x - 3);
  const visible = Math.min(fullWidth, viewEnd - x - 3) - inset;
  return (
    <motion.div
      className={cn(
        "absolute inset-y-1 rounded-md transition-[box-shadow,opacity]",
        selected
          ? "z-10 ring-2 ring-foreground"
          : "ring-1 ring-black/10 ring-inset",
        video
          ? "bg-(--iris-4) text-(--iris-12)"
          : "bg-(--teal-4) text-(--teal-12)",
        (video ? hidden : quiet) && "opacity-55"
      )}
      data-clip-id={clip.id}
      style={{ left: x + 1, width: Math.max(1, width - 2) }}
    >
      <button
        aria-label={name}
        aria-pressed={selected}
        className="absolute inset-0 flex min-w-0 touch-none select-none flex-col rounded-md p-0.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
        data-draggable={locked ? undefined : ""}
        onClick={(event) => {
          if (!event.detail) {
            actions.current.activate(info);
          }
        }}
        onPointerDown={(event) => actions.current.press(event, info)}
        title={name}
        type="button"
      >
        {width > 26 && (
          <span
            className={cn(
              "sticky left-28 flex h-4 w-fit max-w-full shrink-0 items-center gap-1 px-1 font-medium text-meta",
              grips && "px-3"
            )}
          >
            {quiet && width > 56 && <VolumeX className="shrink-0" size={11} />}
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {width > 106 && video && clip.speed !== 1 && (
              <span className="font-mono">{clip.speed}×</span>
            )}
          </span>
        )}
        <span className="relative min-h-0 w-full min-w-0 flex-1 rounded-b-sm">
          {visible > 0 && (
            <motion.span
              aria-hidden="true"
              className="absolute inset-y-0 left-0"
              style={{ x: inset, width: visible }}
            >
              <ClipArtwork
                art={art}
                fadeIn={video ? 0 : clip.fadeIn / clip.length}
                fadeOut={video ? 0 : clip.fadeOut / clip.length}
                fullWidth={fullWidth}
                gain={clip.volume}
                inset={inset}
                length={
                  (clip.length * clip.speed -
                    (video ? (clip.tailTrim ?? 0) : 0)) /
                  clip.available
                }
                muted={quiet}
                offset={clip.offset / clip.available}
                video={video}
                width={visible}
              />
            </motion.span>
          )}
        </span>
      </button>
      {grips &&
        (["start", "end"] satisfies ClipEdge[]).map((edge) => (
          <motion.button
            aria-label={`Trim ${edge} of ${name}`}
            className={cn(
              "absolute inset-y-0 flex touch-none items-center justify-center bg-foreground text-background focus-visible:outline-2 focus-visible:outline-ring",
              edge === "start" ? "left-0 rounded-l-sm" : "right-0 rounded-r-sm"
            )}
            data-draggable=""
            data-trim={edge}
            key={edge}
            onPointerDown={(event) => actions.current.press(event, info, edge)}
            style={{ width: grip }}
            title={`Trim ${edge} · use arrow keys for one frame`}
            type="button"
          >
            <span
              aria-hidden="true"
              className="h-4 w-0.5 rounded-full bg-current"
            />
          </motion.button>
        ))}
    </motion.div>
  );
});
