import type { VideoTimelineProps } from "@splayflo/flow";
import { Button, cn, ExpandBlock } from "@splayflo/uikit";
import { AudioLines, Film, Plus, Upload } from "@splayflo/uikit/icons";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { ClipArtwork } from "./ClipArtwork";
import { formatEditTime } from "./formatEditTime";
import type { TimelineArt, TimelineClip } from "./types";
import type { useTimelineArt } from "./useTimelineArt";
import type { useTimelineRecordings } from "./useTimelineRecordings";
import type { useVideoEditor } from "./useVideoEditor";

function Thumbnail({ art }: { art?: TimelineArt }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const picture = art?.frames[0];
  React.useLayoutEffect(() => {
    if (!(ref.current && picture)) {
      return;
    }
    const canvas = ref.current;
    canvas
      .getContext("2d")
      ?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  }, [picture]);
  return (
    <span className="relative grid h-12 w-20 shrink-0 place-items-center rounded-md bg-black text-white/70">
      {picture ? (
        <canvas
          className="absolute inset-0 h-full w-full rounded-md object-contain"
          height={picture.height}
          ref={ref}
          width={picture.width}
        />
      ) : (
        <Film size={16} />
      )}
    </span>
  );
}

export function TimelineMedia({
  clips,
  editor,
  art,
  fps,
  recordings,
  onImport,
  onAdd,
  onDrag,
}: {
  clips: VideoTimelineProps["clips"];
  editor: ReturnType<typeof useVideoEditor>;
  art: ReturnType<typeof useTimelineArt>;
  fps: number;
  recordings: ReturnType<typeof useTimelineRecordings>;
  onImport: () => void;
  onAdd: (clip: TimelineClip) => void;
  onDrag: (clip: TimelineClip | null) => void;
}) {
  const { locked, original } = editor;
  const sounds = new Map<string, Extract<TimelineClip, { media: unknown }>>();
  for (const track of editor.base.audio) {
    for (const clip of track.clips) {
      if ("media" in clip) {
        sounds.set(clip.media.assetId, clip);
      }
    }
  }
  const sources: { label: string; key: string; clip: TimelineClip }[] =
    clips.map((source, i) => {
      const length = original.pictures[i].length;
      return {
        key: `video-${source.edgeId}`,
        label: source.label || `Input ${i + 1}`,
        clip: {
          id: "",
          edgeId: source.edgeId,
          available: length,
          offset: 0,
          start: 0,
          length,
          speed: 1,
          volume: 1,
          muted: source.edit.audioMuted ?? false,
          x: 0.5,
          y: 0.5,
          scale: 1,
          opacity: 1,
        },
      };
    });
  for (const clip of sounds.values()) {
    sources.push({
      key: `audio-${clip.media.assetId}`,
      label: clip.media.name || "Audio",
      clip: {
        ...clip,
        start: 0,
        offset: 0,
        length: clip.available,
        muted: false,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        fadeInRamp: undefined,
        fadeOutRamp: undefined,
      },
    });
  }
  return (
    <div className="flex min-h-full flex-col gap-3 p-3 lg:p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-sm">Media</h3>
        <Button
          aria-hidden={!recordings.allowed}
          className={cn(!recordings.allowed && "invisible")}
          disabled={!recordings.allowed}
          leftIcon={Upload}
          loading={recordings.importing}
          onClick={onImport}
          size="xs"
          variant="outline"
        >
          Import audio
        </Button>
      </div>
      <div className="grid min-w-0">
        <AnimatePresence initial={false}>
          {sources.map(({ key, clip, label }) => {
            const disabled = locked || !clip.length;
            const create = () => ({ ...clip, id: crypto.randomUUID() });
            return (
              <ExpandBlock className="grid min-w-0 pb-1" key={key}>
                <button
                  aria-label={`Add ${label} to timeline`}
                  className="group flex min-w-0 items-center gap-2 rounded-lg py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring enabled:hover:bg-glass-inset-bg"
                  data-draggable={disabled ? undefined : ""}
                  disabled={disabled}
                  draggable={!disabled}
                  onClick={() => onAdd(create())}
                  onDragEnd={() => onDrag(null)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "copy";
                    event.dataTransfer.setData(
                      "application/x-splayflo-editor-clip",
                      "clip"
                    );
                    onDrag(create());
                  }}
                  title={`${label} · drag to a track or click to add at the playhead`}
                  type="button"
                >
                  {"edgeId" in clip ? (
                    <Thumbnail art={art.video.get(clip.edgeId)} />
                  ) : (
                    <span className="relative grid h-12 w-20 shrink-0 place-items-center rounded-md bg-(--teal-3) text-(--teal-11)">
                      {art.audio.has(clip.media.assetId) ? (
                        <ClipArtwork
                          art={art.audio.get(clip.media.assetId)}
                          video={false}
                          width={80}
                        />
                      ) : (
                        <AudioLines size={16} />
                      )}
                    </span>
                  )}
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="truncate font-medium text-xs">
                      {label}
                    </span>
                    <span className="font-mono text-meta text-muted-foreground tabular-nums">
                      {formatEditTime(clip.length, fps)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center text-muted-foreground transition-[color,opacity] group-hover:text-foreground",
                      disabled && "opacity-0"
                    )}
                  >
                    <Plus size={14} />
                  </span>
                </button>
              </ExpandBlock>
            );
          })}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {!locked && (
          <ExpandBlock key="media-help">
            <p className="border-glass-inset-border border-t pt-3 text-meta text-muted-foreground leading-relaxed">
              Drag media onto a track or tap to add at the playhead. Connect
              videos on the canvas.
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </div>
  );
}
