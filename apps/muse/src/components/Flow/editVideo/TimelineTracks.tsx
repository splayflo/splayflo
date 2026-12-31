import { cn, ExpandBlock, Node as FlowNode } from "@splayflo/uikit";
import {
  Eye,
  EyeOff,
  FileAudio,
  Trash2,
  Volume2,
  VolumeX,
} from "@splayflo/uikit/icons";
import {
  AnimatePresence,
  type MotionValue,
  motion,
  useMotionValueEvent,
  useTransform,
} from "motion/react";
import * as React from "react";
import { formatEditTime } from "./formatEditTime";
import { snapTimelineFrame } from "./snapTimelineFrame";
import { TimelineItem } from "./TimelineItem";
import { TimelineRuler } from "./TimelineRuler";
import type {
  SelectedClip,
  TimelineClip,
  TimelineCommand,
  TrackKind,
} from "./types";
import type { useTimelineArt } from "./useTimelineArt";
import { useTimelineDrag } from "./useTimelineDrag";
import type { EditorProps, useVideoEditor } from "./useVideoEditor";

export function TimelineTracks({
  editor,
  dragged,
  settings,
  playhead,
  playing,
  zoom,
  snap,
  art,
  command,
  seek,
  cancelRef,
  focusClip,
  onImport,
  onDrop,
}: {
  editor: ReturnType<typeof useVideoEditor>;
  dragged: TimelineClip | null;
  settings: EditorProps;
  playhead: MotionValue<number>;
  playing: boolean;
  zoom: number;
  snap: boolean;
  art: ReturnType<typeof useTimelineArt>;
  command: TimelineCommand;
  seek: (frame: number) => void;
  cancelRef: React.RefObject<(() => boolean) | null>;
  focusClip: (selected: SelectedClip) => void;
  onImport?: (index: number) => void;
  onDrop: (files: File[], frame: number, index: number) => void;
}) {
  const { fps } = settings.sources;
  const { model, locked, base, original, plan, selected } = editor;
  const [width, measure] = React.useState(800);
  // Center the drawing window on the nearest page. The two-page raster
  // covers the full viewport even just before the next page takes over.
  const [page, setPage] = React.useState(0);
  const labels = React.useRef<HTMLDivElement>(null);
  const duration = Math.max(
    original.length,
    ...base.audio.map((lane) => {
      const tail = lane.clips.at(-1);
      return tail ? tail.start + tail.length : 0;
    }),
    1
  );
  const unit = (Math.max(1, width - 26) / duration) * zoom;
  const axis = Math.ceil(Math.max(width, duration * unit + 26));
  const { viewport, ruler, position, press, dragging, handlers } =
    useTimelineDrag({
      editor,
      currentFrame: () => playhead.get(),
      unit,
      snap,
      seek,
      command,
      cancelRef,
      focusClip,
    });
  // Keep the controls live without redrawing every clip at the playback rate.
  const activate = (item: SelectedClip) => {
    focusClip(item);
    seek(item.clip.start);
  };
  const actions = React.useRef({ press, activate });
  React.useLayoutEffect(() => {
    actions.current = { press, activate };
  });
  React.useLayoutEffect(() => {
    const root = viewport.current;
    const header = labels.current;
    if (!(root && header)) {
      return;
    }
    const update = () => {
      if (root.clientWidth) {
        measure(Math.max(100, root.clientWidth - header.offsetWidth));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(header);
    return () => observer.disconnect();
  }, [viewport]);
  const previousAxis = React.useRef({ unit, frame: playhead.get() });
  const followFrame = React.useCallback(
    (frame: number) => {
      const root = viewport.current;
      if (!root || dragging) {
        return;
      }
      const previous = previousAxis.current;
      previousAxis.current = { unit, frame };
      const x = frame * unit;
      if (unit !== previous.unit) {
        root.scrollLeft =
          zoom === 1
            ? 0
            : Math.max(0, x - (frame * previous.unit - root.scrollLeft));
      }
      if (
        (playing || previous.frame !== frame || previous.unit !== unit) &&
        (x - root.scrollLeft < 0 || x - root.scrollLeft >= width - 8)
      ) {
        root.scrollLeft = Math.max(0, x - width * 0.1);
      }
      setPage(Math.round(root.scrollLeft / width));
    },
    [unit, playing, zoom, width, viewport, dragging]
  );
  useMotionValueEvent(playhead, "change", followFrame);
  React.useLayoutEffect(
    () => followFrame(playhead.get()),
    [followFrame, playhead]
  );
  // Follow an added lane through its reveal. Leave manual scrolling alone
  // once the new row is at its natural height.
  const counts = React.useRef({
    video: base.video.length,
    audio: base.audio.length,
  });
  React.useLayoutEffect(() => {
    const root = viewport.current;
    const previous = counts.current;
    counts.current = { video: base.video.length, audio: base.audio.length };
    if (!root) {
      return;
    }
    if (base.video.length > previous.video) {
      root.scrollTop = 0;
    }
    if (base.audio.length <= previous.audio) {
      return;
    }
    const row = root.querySelector<HTMLElement>(
      `[data-timeline-kind="audio"][data-lane-index="${base.audio.length - 1}"]`
    );
    const container = row?.closest<HTMLElement>("[data-slot=expand-block]");
    if (!(row && container)) {
      return;
    }
    const follow = () => {
      root.scrollTop = root.scrollHeight;
      if (container.clientHeight >= row.offsetHeight) {
        observer.disconnect();
      }
    };
    const observer = new ResizeObserver(follow);
    observer.observe(container);
    follow();
    return () => observer.disconnect();
  }, [viewport, base.video.length, base.audio.length]);
  const rows = [
    ...model.video
      .map(
        (lane, index) =>
          ({ lane, index, kind: "video" }) satisfies {
            lane: typeof lane;
            index: number;
            kind: TrackKind;
          }
      )
      .reverse(),
    ...model.audio.map(
      (lane, index) =>
        ({ lane, index, kind: "audio" }) satisfies {
          lane: typeof lane;
          index: number;
          kind: TrackKind;
        }
    ),
  ];
  const head = useTransform(playhead, (frame) => frame * unit);
  const end = plan.length * unit;
  const cap = (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-0 z-30 h-4 w-0.5 bg-(--red-9)"
      style={{ x: head }}
    >
      <svg
        aria-hidden="true"
        className="absolute bottom-1 left-1/2 -translate-x-1/2 fill-(--red-9)"
        height="14"
        viewBox="0 0 12 14"
        width="12"
      >
        <path d="M1 0h10q1 0 1 1v7l-6 6-6-6V1q0-1 1-1z" />
      </svg>
    </motion.span>
  );
  return (
    <section
      aria-label="Timeline tracks"
      className="relative min-h-0 flex-1 select-none overflow-auto overscroll-contain rounded-b-2xl bg-background/65 outline-none"
      data-dragging={dragging ? "" : undefined}
      onScroll={(event) =>
        setPage(Math.round(event.currentTarget.scrollLeft / width))
      }
      ref={viewport}
      tabIndex={-1}
      {...handlers}
    >
      <div className="sticky top-0 z-30 flex w-max items-center bg-card">
        <div
          className="sticky left-0 z-20 flex h-[30px] w-28 shrink-0 items-center border-glass-inset-border border-r bg-card px-3 font-medium text-meta text-muted-foreground"
          ref={labels}
        >
          Tracks
        </div>
        <button
          aria-label="Scrub timeline"
          className="relative block touch-none text-left focus-visible:outline-2 focus-visible:outline-ring"
          data-draggable=""
          onPointerDown={(event) => press(event)}
          ref={ruler}
          title="Drag to scrub · use arrow keys to step one frame"
          type="button"
        >
          <TimelineRuler fps={fps} unit={unit} width={axis} />
          {cap}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {rows.map(({ lane, index, kind }) => {
          const video = kind === "video";
          const code = `${video ? "V" : "A"}${index + 1}`;
          const mute = `${lane.muted ? "Unmute" : "Mute"} ${code}`;
          const hide = `${lane.hidden ? "Show" : "Hide"} ${code}`;
          const accept = dragged && video === "edgeId" in dragged;
          const place = (event: React.DragEvent, preview: boolean) => {
            if (!(dragged && accept)) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = "copy";
            const at = Math.max(0, Math.round(position(event.clientX) / unit));
            const start = snapTimelineFrame(
              at,
              { kind, id: dragged.id, index, clip: dragged },
              undefined,
              base,
              playhead.get(),
              snap && !event.altKey ? Math.floor(7 / unit) : 0
            );
            const clip = { ...dragged, start };
            if (!video && original.length > start) {
              clip.length = Math.min(clip.length, original.length - start);
            }
            command(kind, { type: "insert", index, clip }, preview);
            if (!preview) {
              seek(
                lane.clips.find((item) => item.id === clip.id)?.start ?? start
              );
            }
          };
          return (
            <ExpandBlock containerClassName="w-max" key={`${kind}-${lane.id}`}>
              <div
                className={cn(
                  "relative flex w-max border-glass-inset-border border-t",
                  video ? "h-[68px]" : "h-14"
                )}
                data-lane-index={index}
                data-timeline-kind={kind}
              >
                <div className="sticky left-0 z-20 flex w-28 shrink-0 items-center justify-between border-glass-inset-border border-r bg-card px-1.5">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-medium font-mono text-meta",
                      video
                        ? "bg-(--iris-3) text-(--iris-11)"
                        : "bg-(--teal-3) text-(--teal-11)"
                    )}
                  >
                    {code}
                  </span>
                  <div className="flex items-center">
                    {!lane.clips.length && model[kind].length > 1 ? (
                      <FlowNode.Action
                        aria-label={`Remove ${code}`}
                        disabled={locked}
                        onClick={() =>
                          command(kind, { type: "removeTrack", index })
                        }
                        title="Remove empty track"
                        tone="danger"
                      >
                        <Trash2 />
                      </FlowNode.Action>
                    ) : video ? (
                      <FlowNode.Action
                        aria-label={hide}
                        aria-pressed={lane.hidden}
                        disabled={locked}
                        onClick={() =>
                          command(kind, { type: "hideTrack", index })
                        }
                        title={hide}
                      >
                        {lane.hidden ? <EyeOff /> : <Eye />}
                      </FlowNode.Action>
                    ) : (
                      <FlowNode.Action
                        aria-label={`Import on ${code}`}
                        disabled={!onImport}
                        onClick={() => onImport?.(index)}
                        title={`Import audio on ${code}`}
                      >
                        <FileAudio />
                      </FlowNode.Action>
                    )}
                    <FlowNode.Action
                      aria-label={mute}
                      aria-pressed={lane.muted}
                      disabled={locked}
                      onClick={() =>
                        command(kind, { type: "muteTrack", index })
                      }
                      title={mute}
                    >
                      {lane.muted ? <VolumeX /> : <Volume2 />}
                    </FlowNode.Action>
                  </div>
                </div>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: the lane accepts file drops as a shortcut for its Import button. */}
                <div
                  className={cn("relative", accept && "bg-secondary/60")}
                  onDragLeave={(event) => {
                    if (
                      accept &&
                      !(
                        event.relatedTarget instanceof Node &&
                        event.currentTarget.contains(event.relatedTarget)
                      )
                    ) {
                      editor.cancel();
                    }
                  }}
                  onDragOver={(event) => place(event, true)}
                  onDrop={(event) => {
                    if (dragged) {
                      place(event, false);
                      return;
                    }
                    if (video || !onImport) {
                      return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    onDrop(
                      Array.from(event.dataTransfer.files),
                      Math.max(0, Math.floor(position(event.clientX) / unit)),
                      index
                    );
                  }}
                  role="presentation"
                >
                  <button
                    aria-label={`Seek on ${code}`}
                    className="block h-full touch-none text-left focus-visible:outline-2 focus-visible:outline-ring"
                    onPointerDown={(event) => press(event)}
                    type="button"
                  >
                    <svg
                      aria-hidden="true"
                      className="block h-full"
                      width={axis}
                    >
                      <rect
                        className="fill-glass-inset-bg"
                        height="100%"
                        width={Math.min(end, axis)}
                        x={0}
                      />
                      <rect
                        className="fill-border"
                        height="100%"
                        width="1"
                        x={end}
                      />
                    </svg>
                  </button>
                  {!lane.clips.length && (
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-meta text-muted-foreground">
                      {video
                        ? "Move video here"
                        : onImport
                          ? "Drop audio here"
                          : "Empty audio track"}
                    </span>
                  )}
                  {lane.clips.map((clip) => {
                    const picture = "edgeId" in clip;
                    const name = picture
                      ? settings.clips[plan.index.get(clip.edgeId) ?? 0].label
                      : clip.media.name;
                    const length = unit * clip.length;
                    return (
                      <TimelineItem
                        actions={actions}
                        art={
                          picture
                            ? art.video.get(clip.edgeId)
                            : art.audio.get(clip.media.assetId)
                        }
                        clip={clip}
                        hidden={lane.hidden}
                        index={index}
                        key={clip.id}
                        locked={locked}
                        muted={lane.muted}
                        name={name}
                        selected={
                          selected?.kind === kind && selected.id === clip.id
                        }
                        viewEnd={(page + 1.5) * width}
                        viewStart={(page - 0.5) * width}
                        width={length}
                        x={clip.start * unit}
                      />
                    );
                  })}
                  {!video && duration > plan.length && (
                    <motion.span
                      className="pointer-events-none absolute inset-y-0 left-0 z-10 bg-background/55"
                      style={{ x: end, width: Math.max(0, axis - end) }}
                    />
                  )}
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 w-0.5 bg-(--red-9)"
                    style={{ x: head }}
                  />
                </div>
              </div>
            </ExpandBlock>
          );
        })}
        {duration > original.length && !!original.length && (
          <ExpandBlock key="audio-limit">
            <p className="sticky left-0 w-fit px-4 py-2 text-meta text-muted-foreground">
              Audio after {formatEditTime(original.length, fps)} is outside the
              video.
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </section>
  );
}
