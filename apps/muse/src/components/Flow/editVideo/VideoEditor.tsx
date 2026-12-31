import type { VideoEditChange } from "@splayflo/flow";
import {
  Button,
  cn,
  ExpandBlock,
  Node as FlowNode,
  instantIfReduced,
  MOTION_SPRING,
  SegmentedControl,
  useEditorKeyGuard,
  useMotionReduced,
} from "@splayflo/uikit";
import {
  Pause,
  Play,
  Repeat2,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  X,
} from "@splayflo/uikit/icons";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useMotionValue,
  useTransform,
} from "motion/react";
import * as React from "react";
import { applyTimelineEdit } from "./applyTimelineEdit";
import { VIDEO_EDITOR_SLOT } from "./constants";
import { formatEditTime } from "./formatEditTime";
import { getPictureHandle } from "./getPictureHandle";
import { mixEditAudio } from "./mixEditAudio";
import { PicturePositioner } from "./PicturePositioner";
import { TimelineInspector } from "./TimelineInspector";
import { TimelineMedia } from "./TimelineMedia";
import { TimelineToolbar } from "./TimelineToolbar";
import { TimelineTracks } from "./TimelineTracks";
import type { SelectedClip, TimelineClip, TimelineCommand } from "./types";
import { useEditVideoTransport } from "./useEditVideoTransport";
import { useTimelineArt } from "./useTimelineArt";
import { useTimelineRecordings } from "./useTimelineRecordings";
import { type EditorProps, useVideoEditor } from "./useVideoEditor";

const PANELS = [
  { value: "media", label: "Media" },
  { value: "player", label: "Preview" },
  { value: "adjust", label: "Adjust" },
];

export function VideoEditor(
  settings: EditorProps & { onRenderReady?: (ready: boolean) => void }
) {
  const { sources, clips, output } = settings;
  const { fps, width, height } = sources;
  const present = useIsPresent();
  // Undo can return to a cut with no frames. Keep its recovery in reach
  // without allowing new placements until the source is usable again.
  const history = present && !settings.readOnly ? settings.history : undefined;
  const reduced = useMotionReduced();
  const root = React.useRef<HTMLDivElement>(null);
  const file = React.useRef<HTMLInputElement>(null);
  const importLane = React.useRef<number | undefined>(undefined);
  const cancelDrag = React.useRef<(() => boolean) | null>(null);
  const [pane, show] = React.useState("player");
  const [zoom, setZoom] = React.useState(1);
  const [snap, setSnap] = React.useState(true);
  const [repeat, setRepeat] = React.useState(false);
  const editor = useVideoEditor(settings);
  const [binDrag, setBinDrag] = React.useState<{
    clip: TimelineClip;
    base: typeof editor.base;
  } | null>(null);
  const {
    original,
    spans,
    edits,
    plan,
    selected,
    base,
    locked,
    command: edit,
  } = editor;
  const dragged = binDrag?.base === base && !locked ? binDrag.clip : null;
  const dragSource = (clip: TimelineClip | null) => {
    if (clip && !locked) {
      if (playing) {
        seek(currentFrame());
      }
      setBinDrag({ clip, base });
    } else {
      setBinDrag(null);
      editor.cancel();
    }
  };
  const recordings = useTimelineRecordings(settings, editor);
  const empty =
    original.emptySource === undefined
      ? undefined
      : clips[original.emptySource];
  // An older cut can drop every frame of a replacement. Restore the
  // dropped frames first so the user's trims survive whenever possible.
  const recovery: VideoEditChange | null = empty
    ? settings.seamless || settings.loop
      ? { kind: "restoreDroppedFrames", label: "Restore dropped frames" }
      : empty.edit.head || empty.edit.tail || empty.edit.points.length
        ? {
            kind: "resetClipTiming",
            label: "Reset clip timing",
            edgeId: empty.edgeId,
          }
        : null
    : null;
  const visibleRecovery = settings.readOnly ? null : recovery;
  const art = useTimelineArt(sources, editor, recordings);
  const { mix: prepared } = recordings;
  const failed = original.audible.find(
    ({ index }) => sources.tracks[index]?.audioError
  );
  const failure = failed
    ? `${clips[failed.index].label}: ${sources.tracks[failed.index].audioError}. Mute the clip to continue.`
    : recordings.failure;
  const audible =
    prepared?.soundtrack ||
    prepared?.effects.length ||
    original.audible.some(({ index }) => spans[index]);
  const mix = React.useCallback(
    () => mixEditAudio(spans, edits, original, fps, prepared),
    [spans, edits, original, fps, prepared]
  );
  const last = Math.max(0, plan.length - 1);
  const playable = present && !empty && !!plan.length && !editor.drafting;
  const { onRenderReady } = settings;
  const ready = playable && !!prepared && !failure && !recordings.importing;
  React.useLayoutEffect(() => {
    onRenderReady?.(ready);
  }, [onRenderReady, ready]);
  const playhead = useMotionValue(0);
  const tick = React.useCallback((at: number) => playhead.set(at), [playhead]);
  const transport = useEditVideoTransport({
    sources,
    plan,
    mix: audible && !failure ? mix : null,
    enabled: playable,
    onPlaybackFrame: tick,
  });
  const {
    setRequest,
    request,
    canvas,
    error,
    soundEnabled,
    disableSound,
    enableSound,
  } = transport;
  const playing = request.mode !== "still" && !error;
  const frame = Math.min(last, request.start);
  const handle =
    playing || locked ? null : getPictureHandle(plan, sources, selected, frame);
  const currentFrame = () => (playing ? Math.min(last, playhead.get()) : frame);
  React.useLayoutEffect(() => {
    if (!playing) {
      playhead.set(frame);
    }
  }, [frame, playing, playhead]);
  const time = useTransform(playhead, (value) => formatEditTime(value, fps));
  const seek = React.useCallback(
    (next: number) => {
      const start = Math.max(0, Math.round(next));
      setRequest((current) =>
        current.mode === "still" && current.start === start
          ? current
          : { mode: "still", start }
      );
    },
    [setRequest]
  );
  React.useEffect(() => {
    if (!present || failure) {
      disableSound();
    }
  }, [present, failure, disableSound]);
  const togglePlay = () => {
    if (playing) {
      seek(currentFrame());
    } else if (playable) {
      show("player");
      const start = frame === last ? 0 : frame;
      playhead.set(start);
      setRequest({
        mode: repeat ? "loop" : "play",
        start,
      });
    }
  };
  const focusClip = (item: SelectedClip) =>
    editor.select({ kind: item.kind, id: item.id });
  const command: TimelineCommand = (kind, action, preview) => {
    if (locked) {
      return;
    }
    const at = currentFrame();
    if (playing) {
      seek(at);
    }
    const tracks = edit(kind, action, preview);
    if (
      action.type === "trim" ||
      action.type === "move" ||
      action.type === "speed"
    ) {
      const item = tracks
        .flatMap((lane) => lane.clips)
        .find((clip) => clip.id === action.id);
      if (!item) {
        return;
      }
      if (action.type === "trim") {
        seek(
          action.edge === "start" ? item.start : item.start + item.length - 1
        );
      } else if (action.type === "speed" && selected?.id === item.id) {
        const prior = selected.clip;
        if (at >= prior.start && at < prior.start + prior.length) {
          const offset = Math.floor(
            ((at - prior.start) * prior.speed) / item.speed
          );
          seek(item.start + Math.min(item.length - 1, offset));
        }
      } else if (at < item.start || at >= item.start + item.length) {
        seek(item.start);
      }
    }
  };
  const splitKind = selected?.kind ?? "video";
  const subscribe = React.useCallback(
    (update: () => void) => playhead.on("change", update),
    [playhead]
  );
  const targetAtPlayhead = () => {
    const at = currentFrame();
    const atPlayhead = (clip: TimelineClip) =>
      at > clip.start && at < clip.start + clip.length;
    return selected
      ? editor.model[splitKind][selected.index].clips.find(atPlayhead)
      : editor.model.video
          .findLast((lane) => !lane.hidden && lane.clips.some(atPlayhead))
          ?.clips.find(atPlayhead);
  };
  // Only redraw the controls on crossing a cut, not on every decoded frame.
  const splitTarget = React.useSyncExternalStore(subscribe, targetAtPlayhead);
  const canSplit = !!splitTarget;
  const split = () => {
    const item = targetAtPlayhead();
    if (!item) {
      return;
    }
    command(splitKind, {
      type: "split",
      fps,
      id: item.id,
      newId: crypto.randomUUID(),
      frame: currentFrame(),
    });
  };
  const duplicate = () => {
    if (!selected) {
      return;
    }
    const { clip, index, kind } = selected;
    command(kind, {
      type: "insert",
      index,
      clip: {
        ...clip,
        id: crypto.randomUUID(),
        start: clip.start + clip.length,
      },
    });
  };
  const remove = () => {
    if (selected) {
      command(selected.kind, { type: "delete", id: selected.id });
    }
  };
  const add = (clip: TimelineClip) => {
    if (locked) {
      return;
    }
    const kind = "edgeId" in clip ? "video" : "audio";
    let lanes = base[kind];
    const start = currentFrame();
    const length =
      kind === "audio" && original.length > start
        ? Math.min(clip.length, original.length - start)
        : clip.length;
    let index = lanes.findIndex(
      (lane) =>
        !(lane.hidden || lane.muted) &&
        lane.clips.every(
          (c) => c.start >= start + length || c.start + c.length <= start
        )
    );
    if (index < 0) {
      index = lanes.length;
      lanes = applyTimelineEdit(
        lanes,
        { type: "addTrack", newId: crypto.randomUUID() },
        false
      );
    }
    editor.commit(
      kind,
      applyTimelineEdit(
        lanes,
        { type: "insert", index, clip: { ...clip, start, length } },
        false
      ),
      "Add clip"
    );
    editor.select({ kind, id: clip.id });
    show("player");
    seek(start);
  };
  const pick = (lane?: number) => {
    importLane.current = lane;
    if (playing) {
      seek(currentFrame());
    }
    file.current?.click();
  };
  const drop = (files: File[], at: number, lane?: number) => {
    if (!(files.length && recordings.allowed)) {
      return;
    }
    seek(at);
    recordings.add(files, at, lane);
  };
  const guard = useEditorKeyGuard({
    rootRef: root,
    slot: VIDEO_EDITOR_SLOT,
    onKey: (event) => {
      if (event.defaultPrevented) {
        return true;
      }
      const target = event.target;
      if (event.key === "Escape") {
        if (dragged) {
          dragSource(null);
          return true;
        }
        if (cancelDrag.current?.()) {
          return true;
        }
        if (editor.drafting) {
          editor.cancel();
          return true;
        }
        if (recordings.importing) {
          recordings.cancelImport();
          return true;
        }
        return false;
      }
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return false;
      }
      if (history?.handleKey(event)) {
        return true;
      }
      if (event.metaKey || event.ctrlKey) {
        if (event.code !== "KeyD") {
          return false;
        }
        event.preventDefault();
        duplicate();
        return true;
      }
      const edge =
        target instanceof Element
          ? target.closest("[data-trim]")?.getAttribute("data-trim")
          : null;
      if (event.code === "Space" || event.key === " ") {
        if (
          target instanceof HTMLButtonElement &&
          target.matches(":focus-visible")
        ) {
          return false;
        }
        if (!event.repeat) {
          togglePlay();
        }
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const delta =
          (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 10 : 1);
        if ((edge === "start" || edge === "end") && selected) {
          const at =
            selected.clip.start + (edge === "end" ? selected.clip.length : 0);
          command(selected.kind, {
            type: "trim",
            edge,
            id: selected.id,
            frame: at + delta,
          });
        } else {
          seek(Math.max(0, Math.min(last, currentFrame() + delta)));
        }
      } else if (event.key === "Home") {
        seek(0);
      } else if (event.key === "End") {
        seek(last);
      } else if (event.code === "KeyS" || event.key === "s") {
        split();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        remove();
      } else {
        return false;
      }
      event.preventDefault();
      return true;
    },
  });
  React.useLayoutEffect(() => {
    root.current?.focus();
  }, []);
  const ratio = Math.min(1, 1280 / Math.max(width, height));
  const notice = empty
    ? `${empty.label} has no frames left.${recovery ? "" : " Replace its source on the canvas."}`
    : recordings.error || failure || error || output?.error;
  const laneCount = base.video.length + base.audio.length;
  const soundLabel = soundEnabled ? "Mute preview" : "Unmute preview";
  const canSound = !!audible && !failure && !!prepared;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: this wrapper routes file drops to the Import audio button.
    <div
      role="presentation"
      {...guard}
      className="nodrag nokey nopan nowheel flex min-h-0 flex-1 flex-col outline-none"
      data-slot="video-workspace"
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        drop(Array.from(event.dataTransfer.files), currentFrame());
      }}
      ref={root}
      tabIndex={-1}
    >
      <input
        accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.aac"
        aria-label="Audio files"
        disabled={!recordings.allowed || recordings.importing}
        hidden
        multiple
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          drop(files, currentFrame(), importLane.current);
        }}
        ref={file}
        type="file"
      />
      <div className="shrink-0 px-3 pt-2 lg:hidden">
        <SegmentedControl items={PANELS} onValueChange={show} value={pane} />
      </div>
      <div className="flex min-h-0 flex-1">
        <aside
          aria-label="Source media"
          className={cn(
            "min-w-0 flex-1 overflow-y-auto lg:block lg:w-60 lg:flex-none lg:border-glass-inset-border lg:border-r xl:w-64",
            pane !== "media" && "hidden"
          )}
        >
          <TimelineMedia
            art={art}
            clips={clips}
            editor={editor}
            fps={fps}
            onAdd={add}
            onDrag={dragSource}
            onImport={() => pick()}
            recordings={recordings}
          />
        </aside>
        <div
          className={cn(
            "min-w-0 flex-1 flex-col bg-background/75 lg:flex",
            pane === "player" ? "flex" : "hidden"
          )}
        >
          <div className="relative min-h-0 flex-1 p-3 sm:p-5">
            <div className="relative size-full">
              <canvas
                aria-label="Video preview"
                className="block h-full w-full object-contain"
                height={Math.max(1, Math.round(height * ratio))}
                ref={canvas}
                width={Math.max(1, Math.round(width * ratio))}
              />
              {handle && (
                <PicturePositioner
                  canvas={canvas}
                  command={command}
                  editor={editor}
                  handle={handle}
                  key={handle.clip.id}
                  settings={settings}
                />
              )}
            </div>
            {!plan.length && (
              <div className="absolute inset-0 grid place-items-center p-4 text-center text-muted-foreground text-sm">
                {empty
                  ? "No frames to preview."
                  : "Add a video from Media to start your edit."}
              </div>
            )}
          </div>
          <div className="flex min-h-11 shrink-0 items-center justify-between gap-1 px-2 pb-2 sm:gap-3 sm:px-4">
            <div className="flex flex-1 items-baseline gap-1.5 font-mono text-meta tabular-nums">
              <motion.span data-slot="video-time">{time}</motion.span>
              <span className="hidden text-muted-foreground sm:inline">
                / {formatEditTime(plan.length, fps)}
              </span>
            </div>
            <div className="flex items-center justify-center gap-1 sm:gap-2">
              <FlowNode.Action
                aria-label="Previous frame"
                disabled={!(playing || frame)}
                onClick={() => seek(currentFrame() - 1)}
                title="Previous frame · ←"
              >
                <StepBack />
              </FlowNode.Action>
              <Button
                aria-label={playing ? "Pause" : "Play edit"}
                disabled={!playable}
                onClick={togglePlay}
                size="sm"
                title="Play or pause · Space"
                variant="subtle"
              >
                {playing ? (
                  <Pause fill="currentColor" size={15} />
                ) : (
                  <Play fill="currentColor" size={15} />
                )}
              </Button>
              <FlowNode.Action
                aria-label="Next frame"
                disabled={!playing && frame === last}
                onClick={() => seek(currentFrame() + 1)}
                title="Next frame · →"
              >
                <StepForward />
              </FlowNode.Action>
            </div>
            <div className="flex flex-1 items-center justify-end gap-0.5 sm:gap-1">
              <span className="mr-2 hidden font-mono text-meta text-muted-foreground xl:inline">
                {width}×{height} · {Number(fps.toFixed(2))} fps
              </span>
              <FlowNode.Action
                aria-label="Loop preview"
                aria-pressed={repeat}
                onClick={() => {
                  setRepeat(!repeat);
                  if (playing) {
                    setRequest({
                      mode: repeat ? "play" : "loop",
                      start: currentFrame(),
                    });
                  }
                }}
                title="Loop preview"
              >
                <Repeat2
                  className={cn("transition-colors", repeat && "text-primary")}
                />
              </FlowNode.Action>
              <FlowNode.Action
                aria-label={soundLabel}
                disabled={!(canSound || soundEnabled)}
                onClick={soundEnabled ? disableSound : enableSound}
                title={canSound ? soundLabel : "No audible clips"}
              >
                {soundEnabled ? <Volume2 /> : <VolumeX />}
              </FlowNode.Action>
            </div>
          </div>
        </div>
        <aside
          aria-label="Clip inspector"
          className={cn(
            "min-w-0 flex-1 overflow-y-auto lg:block lg:w-64 lg:flex-none lg:border-glass-inset-border lg:border-l xl:w-72",
            pane !== "adjust" && "hidden"
          )}
        >
          <TimelineInspector
            canPosition={Boolean(handle?.regions.length)}
            command={command}
            currentFrame={currentFrame}
            editor={editor}
            inside={!!selected && splitTarget?.id === selected.id}
            settings={settings}
          />
        </aside>
      </div>
      <AnimatePresence initial={false}>
        {(notice || original.limited || recordings.importing) && (
          <ExpandBlock
            className="flex flex-wrap items-center justify-between gap-2 border-glass-inset-border border-t px-4 py-2 text-xs"
            key={
              empty
                ? (visibleRecovery?.kind ?? "source")
                : recordings.importing
                  ? "importing"
                  : recordings.error
                    ? "import-error"
                    : recordings.failure
                      ? "recording"
                      : error
                        ? "preview"
                        : notice
                          ? "warning"
                          : "shorter"
            }
          >
            <output
              className="wrap-anywhere min-w-0"
              role={notice ? "alert" : "status"}
            >
              {notice ||
                (recordings.importing
                  ? "Importing audio…"
                  : "A shorter source limited a clip. Review its trim before rendering.")}
            </output>
            {visibleRecovery && (
              <Button
                onClick={() => settings.onChange(visibleRecovery)}
                size="xs"
                variant="outline"
              >
                {visibleRecovery.label}
              </Button>
            )}
            {recordings.failure && (
              <Button onClick={recordings.retry} size="xs" variant="outline">
                Retry audio
              </Button>
            )}
            {error && (
              <Button
                onClick={() => setRequest({ mode: "still", start: frame })}
                size="xs"
                variant="outline"
              >
                Retry preview
              </Button>
            )}
            {recordings.importing && (
              <Button
                onClick={recordings.cancelImport}
                size="xs"
                variant="outline"
              >
                Cancel
              </Button>
            )}
            {recordings.error && (
              <FlowNode.Action
                aria-label="Dismiss import error"
                onClick={recordings.clearError}
              >
                <X />
              </FlowNode.Action>
            )}
          </ExpandBlock>
        )}
      </AnimatePresence>
      <motion.section
        animate={{
          height:
            laneCount === 2 ? "14rem" : laneCount === 3 ? "18rem" : "22rem",
        }}
        aria-label="Timeline"
        className="flex max-h-[50%] min-h-0 shrink-0 flex-col"
        initial={false}
        transition={instantIfReduced(MOTION_SPRING.resize, reduced)}
      >
        <TimelineToolbar
          canSplit={canSplit}
          command={command}
          duplicate={duplicate}
          editor={editor}
          history={history}
          remove={remove}
          setSnap={setSnap}
          setZoom={setZoom}
          snap={snap}
          split={split}
          zoom={zoom}
        />
        <TimelineTracks
          art={art}
          cancelRef={cancelDrag}
          command={command}
          dragged={dragged}
          editor={editor}
          focusClip={focusClip}
          onDrop={drop}
          onImport={recordings.allowed ? pick : undefined}
          playhead={playhead}
          playing={playing}
          seek={seek}
          settings={settings}
          snap={snap}
          zoom={zoom}
        />
      </motion.section>
    </div>
  );
}
