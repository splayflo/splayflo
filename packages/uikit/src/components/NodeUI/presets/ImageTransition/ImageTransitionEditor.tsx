import { AnimatePresence } from "motion/react";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Slider } from "@/components/Slider";
import { Pause, Play } from "@/icons";
import { cn } from "@/utils/cn";
import { IMAGE_TRANSITION_SETTINGS } from "./constants";
import type {
  ImageTransitionEdit,
  ImageTransitionPoint,
  ImageTransitionScene,
  ImageTransitionSegment,
  ImageTransitionSource,
} from "./ImageTransition.types";
import { ImageTransitionInspector } from "./ImageTransitionInspector";
import { ImageTransitionNavigation } from "./ImageTransitionNavigation";
import { ImageTransitionPointEditor } from "./ImageTransitionPointEditor";
import { ImageTransitionTimeline } from "./ImageTransitionTimeline";
import { ImageTransitionView } from "./ImageTransitionView";
import { useImageTransitionPlayback } from "./useImageTransitionPlayback";
import { coverImageTransitionFraming } from "./utils/coverImageTransitionFraming";
import { imageTransitionImageCoverage } from "./utils/imageTransitionImageCoverage";
import { imageTransitionPairKey } from "./utils/imageTransitionPairKey";
import { imageTransitionTimeline } from "./utils/imageTransitionTimeline";

export type ImageTransitionEditorProps = {
  sources: readonly ImageTransitionSource[];
  value: ImageTransitionScene;
  onChange: (
    scene: ImageTransitionScene,
    gesture?: ImageTransitionEdit
  ) => void;
  onRemoveSource?: (id: string) => void;
  actions?: ReactNode;
};

export function ImageTransitionEditor({
  sources,
  value,
  onChange,
  onRemoveSource,
  actions,
}: ImageTransitionEditorProps) {
  const segments = useMemo(() => imageTransitionTimeline(value), [value]);
  const duration = segments.at(-1)?.end ?? 0;
  const first = segments[0];
  const playback = useImageTransitionPlayback(duration, first?.start ?? 0);
  const [selection, setSelection] = useState<{
    kind: "image" | "transition";
    from: string;
    to: string;
  } | null>(first ?? null);
  const [mode, setMode] = useState<"transition" | "sequence">("transition");
  const [panel, setPanel] = useState<"connection" | "camera">("connection");
  const [moment, setMoment] = useState<"start" | "end">("start");
  const [ready, setReady] = useState(false);
  const [sourceAspects, setSourceAspects] = useState<
    ReadonlyMap<string, number>
  >(new Map());
  const fits = useMemo(() => {
    const aspect = sourceAspects.get(value.order[0] ?? "") ?? 1;
    return new Map(
      [...sourceAspects].map(([id, sourceAspect]) => [
        id,
        {
          x: Math.min(1, aspect / sourceAspect),
          y: Math.min(1, sourceAspect / aspect),
        },
      ])
    );
  }, [sourceAspects, value.order]);
  const reorderGesture = useRef<string | null>(null);
  const currentValue = useRef(value);
  currentValue.current = value;
  const onReady = useCallback(
    (next: boolean) => {
      setReady(next);
      if (!next) {
        playback.pause();
      }
    },
    [playback.pause]
  );
  const selected =
    segments.find(
      (item) =>
        item.kind === selection?.kind &&
        item.from === selection.from &&
        item.to === selection.to
    ) ??
    first ??
    null;
  const from = sources.find((source) => source.id === selected?.from),
    to = sources.find((source) => source.id === selected?.to);
  const ordered = value.order.flatMap((id) => {
    const source = sources.find((item) => item.id === id);
    return source ? [source] : [];
  });
  const key = selected
    ? imageTransitionPairKey(selected.from, selected.to)
    : "";
  const transition = {
    ...IMAGE_TRANSITION_SETTINGS,
    ...value.transitions[key],
  };
  const choose = (segment: ImageTransitionSegment) => {
    setPanel(segment.kind === "transition" ? "connection" : "camera");
    setSelection(segment);
    setMoment("start");
    setMode("transition");
    playback.seek(segment.start);
  };
  const change = (
    scene: ImageTransitionScene,
    gesture?: ImageTransitionEdit
  ) => {
    playback.pause();
    setMode("transition");
    if (selected) {
      const next = imageTransitionTimeline(scene).find(
        (segment) =>
          segment.kind === selected.kind &&
          segment.from === selected.from &&
          segment.to === selected.to
      );
      if (next) {
        const relative =
          (playback.time - selected.start) / (selected.end - selected.start);
        playback.seek(
          next.start +
            (next.end - next.start) *
              (selected.kind === "image"
                ? Math.max(0, Math.min(1, relative))
                : relative > 0 && relative < 1
                  ? relative
                  : Math.max(
                      0.1,
                      (scene.transitions[key]?.handoff ?? 0.5) - 0.04
                    ))
        );
      }
    }
    currentValue.current = scene;
    onChange(scene, gesture);
  };
  const anchor = (
    side: "exit" | "entry",
    point: ImageTransitionPoint,
    gesture: ImageTransitionEdit
  ) => {
    if (!selected || selected.kind !== "transition") {
      return;
    }
    const base = currentValue.current;
    const settings = {
      ...IMAGE_TRANSITION_SETTINGS,
      ...base.transitions[key],
      connection: true,
      style: "dive",
      [side]: point,
    } satisfies typeof transition;
    change(
      { ...base, transitions: { ...base.transitions, [key]: settings } },
      gesture
    );
    const progress =
      side === "exit"
        ? settings.handoff * 0.86
        : settings.handoff + (1 - settings.handoff) * 0.14;
    playback.seek(selected.start + (selected.end - selected.start) * progress);
  };
  const framePoint = from ? value.shots[from.id]?.start : undefined;
  const cameraEditing = selected?.kind === "image" || panel === "camera";
  const leftFrame =
    selected?.kind === "transition"
      ? value.shots[selected.from]?.end
      : framePoint;
  const rightSource = selected?.kind === "image" ? from : to;
  const rightFrame = selected
    ? selected.kind === "image"
      ? value.shots[selected.from]?.end
      : value.shots[selected.to]?.start
    : undefined;
  const inspectMoment = (next: "start" | "end") => {
    setMoment(next);
    if (selected) {
      playback.seek(next === "start" ? selected.start : selected.end);
    }
  };
  const editFramePoint = (
    id: string,
    frameKey: "start" | "end",
    point: ImageTransitionPoint,
    edit: ImageTransitionEdit,
    inspect: "start" | "end"
  ) => {
    const base = currentValue.current,
      shot = base.shots[id];
    if (shot && selected) {
      setMoment(inspect);
      const next = { ...shot[frameKey], ...point };
      const constrained = coverImageTransitionFraming(
        next,
        fits.get(id) ?? { x: 1, y: 1 },
        1,
        0
      );
      change(
        {
          ...base,
          shots: {
            ...base.shots,
            [id]: {
              ...shot,
              [frameKey]: { ...next, x: constrained.x, y: constrained.y },
            },
          },
        },
        edit
      );
      playback.seek(inspect === "start" ? selected.start : selected.end);
    }
  };
  const progress = selected
    ? Math.max(
        0,
        Math.min(
          1,
          (playback.time - selected.start) / (selected.end - selected.start)
        )
      )
    : 0;
  const phase =
    progress < transition.handoff - transition.softness / 2
      ? "Approaching"
      : progress > transition.handoff + transition.softness / 2
        ? "Emerging"
        : "Connecting";
  const paneHeight = "h-[clamp(500px,calc(100dvh-330px),740px)]";
  return (
    <div
      className="flex min-w-0 flex-col gap-5 p-4 text-foreground"
      data-slot="image-transition-editor"
      tabIndex={-1}
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium text-sm">Image sequence</h2>
          <span className="text-meta text-muted-foreground">
            {ordered.length} images · {duration.toFixed(1)} s
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-meta">
            <Checkbox
              aria-label="Loop sequence"
              checked={value.loop === true}
              disabled={ordered.length === 0}
              onCheckedChange={(checked) => {
                const next = { ...value, loop: checked === true };
                change(next, { id: crypto.randomUUID(), final: true });
                if (
                  !next.loop &&
                  selected?.kind === "transition" &&
                  selected.from === value.order.at(-1) &&
                  selected.to === value.order[0]
                ) {
                  const beginning = imageTransitionTimeline(next)[0];
                  if (beginning) {
                    choose(beginning);
                  }
                }
              }}
            />
            Loop sequence
          </label>
          <div className="flex items-center gap-2">{actions}</div>
        </div>
      </header>
      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[180px_minmax(0,1fr)_300px]">
        <ImageTransitionNavigation
          onChoose={choose}
          onDragEnd={() => {
            const id = reorderGesture.current;
            reorderGesture.current = null;
            if (id) {
              change(currentValue.current, { id, final: true });
            }
          }}
          onDragStart={() => {
            reorderGesture.current = crypto.randomUUID();
          }}
          onRemove={onRemoveSource}
          onReorder={(rank, source) => {
            const base = currentValue.current,
              order = base.order.filter((id) => id !== source.id);
            order.splice(rank - 1, 0, source.id);
            const next = { ...base, order };
            change(next, {
              id: reorderGesture.current ?? crypto.randomUUID(),
              final: reorderGesture.current === null,
            });
            const segment = imageTransitionTimeline(next).find(
              (item) => item.kind === "image" && item.from === source.id
            );
            if (segment) {
              choose(segment);
            }
          }}
          ordered={ordered}
          segments={segments}
          selected={selected}
          sources={sources}
        />
        <main className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-sm">
              {mode === "sequence"
                ? value.loop
                  ? "Loop preview"
                  : "Whole sequence"
                : selected?.kind === "transition"
                  ? `${from?.name ?? "Image"} → ${to?.name ?? "Image"}`
                  : (from?.name ?? "Preview")}
            </h3>
            {selected?.kind === "transition" && mode === "transition" && (
              <span className="font-mono text-meta text-muted-foreground">
                {phase} · {Math.round(progress * 100)}%
              </span>
            )}
          </div>
          <div
            className={cn(
              "grid min-w-0 grid-cols-2 gap-4",
              mode === "sequence" || !from
                ? "grid-cols-1"
                : "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]"
            )}
          >
            {from && (selected?.kind === "transition" || framePoint) && (
              <div
                className={cn(
                  "order-2 h-[440px] min-w-0 xl:order-1",
                  paneHeight,
                  mode === "sequence" && "hidden"
                )}
              >
                <ImageTransitionPointEditor
                  coverage={
                    cameraEditing
                      ? imageTransitionImageCoverage(value, from.id)
                      : undefined
                  }
                  disabledPoint={cameraEditing && (leftFrame?.zoom ?? 1) <= 1}
                  fit={fits.get(from.id)}
                  framing={cameraEditing ? leftFrame : undefined}
                  help={
                    cameraEditing
                      ? "Source inspection does not change the crop. Camera zoom creates more pan room; the center stays within the available crop."
                      : undefined
                  }
                  key={`${key}-leave-${from.src}`}
                  label={
                    selected?.kind === "image"
                      ? "Start frame"
                      : cameraEditing
                        ? "Departure frame"
                        : "Leave"
                  }
                  onChange={(point, edit) => {
                    if (selected?.kind === "transition" && !cameraEditing) {
                      anchor("exit", point, edit);
                    } else {
                      editFramePoint(
                        from.id,
                        selected?.kind === "transition" ? "end" : "start",
                        point,
                        edit,
                        "start"
                      );
                    }
                  }}
                  onSelect={
                    selected?.kind === "image"
                      ? () => inspectMoment("start")
                      : undefined
                  }
                  point={
                    selected?.kind === "transition" && !cameraEditing
                      ? transition.exit
                      : (leftFrame ?? { x: 0.5, y: 0.5 })
                  }
                  selected={
                    selected?.kind === "image" ? moment === "start" : undefined
                  }
                  source={from}
                />
              </div>
            )}
            <div
              className={cn(
                "order-1 col-span-2 flex min-w-0 flex-col gap-3 xl:order-2 xl:col-span-1",
                paneHeight,
                (mode === "sequence" || !from) && "col-span-1"
              )}
            >
              <div className="flex min-h-10 flex-col gap-1">
                <h3 className="font-medium text-sm">Result</h3>
                <span className="text-meta text-muted-foreground">
                  {mode === "sequence"
                    ? "All images and transitions"
                    : selected?.kind === "image"
                      ? "Start frame → End frame"
                      : cameraEditing
                        ? "The image frames shared by this connection"
                        : "Play or scrub the full connection"}
                </span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col">
                <ImageTransitionView
                  onReadyChange={onReady}
                  onSourceAspects={setSourceAspects}
                  scene={value}
                  sources={sources}
                  time={playback.time}
                />
              </div>
              <p className="min-h-8 text-meta text-muted-foreground">
                {selected?.kind === "transition" && mode === "transition"
                  ? cameraEditing
                    ? "These frames also control the neighboring image clips."
                    : "Drag either source target; the result updates here."
                  : "Your prepared images, rendered through the shared camera."}
              </p>
            </div>
            {selected && rightSource && (
              <div
                className={cn(
                  "order-3 h-[440px] min-w-0",
                  paneHeight,
                  mode === "sequence" && "hidden"
                )}
              >
                <ImageTransitionPointEditor
                  coverage={
                    cameraEditing
                      ? imageTransitionImageCoverage(value, rightSource.id)
                      : undefined
                  }
                  disabledPoint={cameraEditing && (rightFrame?.zoom ?? 1) <= 1}
                  fit={fits.get(rightSource.id)}
                  framing={cameraEditing ? rightFrame : undefined}
                  help={
                    cameraEditing
                      ? "Source inspection does not change the crop. Camera zoom creates more pan room; the center stays within the available crop."
                      : undefined
                  }
                  key={`${key}-enter-${rightSource.src}`}
                  label={
                    selected.kind === "image"
                      ? "End frame"
                      : cameraEditing
                        ? "Arrival frame"
                        : "Enter"
                  }
                  onChange={(point, edit) =>
                    cameraEditing
                      ? editFramePoint(
                          rightSource.id,
                          selected.kind === "image" ? "end" : "start",
                          point,
                          edit,
                          "end"
                        )
                      : anchor("entry", point, edit)
                  }
                  onSelect={
                    selected.kind === "image"
                      ? () => inspectMoment("end")
                      : undefined
                  }
                  point={
                    cameraEditing
                      ? (rightFrame ?? { x: 0.5, y: 0.5 })
                      : transition.entry
                  }
                  selected={
                    selected.kind === "image" ? moment === "end" : undefined
                  }
                  source={rightSource}
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              aria-label={
                playback.playing
                  ? "Pause preview"
                  : selected?.kind === "transition"
                    ? "Play transition"
                    : "Play image"
              }
              className="min-w-36"
              disabled={!ready || playback.reduced || !selected}
              onClick={() => {
                if (playback.playing) {
                  playback.pause();
                } else if (selected) {
                  setMode("transition");
                  playback.playSegment(selected.start, selected.end);
                }
              }}
              size="xs"
              variant="outline"
            >
              {playback.playing ? (
                <Pause aria-hidden className="size-3.5" />
              ) : (
                <Play aria-hidden className="size-3.5" />
              )}
              {playback.playing
                ? "Pause"
                : selected?.kind === "transition"
                  ? "Play transition"
                  : "Play image"}
            </Button>
            <Button
              aria-label={value.loop ? "Play loop" : "Play sequence"}
              disabled={!ready || playback.reduced || duration === 0}
              onClick={() => {
                setMode("sequence");
                playback.playSegment(0, duration, value.loop === true);
              }}
              size="xs"
              variant="plain"
            >
              {value.loop ? "Play loop" : "Play sequence"}
            </Button>
            <span className="font-mono text-meta text-muted-foreground">
              {playback.time.toFixed(2)} s
            </span>
            <AnimatePresence initial={false}>
              {playback.reduced && (
                <ExpandBlock key="reduced">
                  <span className="text-meta text-muted-foreground">
                    Reduced motion: drag the playhead to inspect stills.
                  </span>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </div>
          {selected && mode === "transition" && (
            <div
              className="flex flex-col gap-1 rounded-media border border-border p-3"
              data-slot="image-transition-focused-scrub"
            >
              <div className="flex items-center justify-between gap-3 text-meta text-muted-foreground">
                <span>
                  {selected.kind === "image" ? "Start frame" : "Departure"}
                </span>
                <span>
                  {selected.kind === "image" ? "Image motion" : "Connection"}
                </span>
                <span>
                  {selected.kind === "image" ? "End frame" : "Arrival"}
                </span>
              </div>
              <Slider
                aria-label={
                  selected.kind === "image"
                    ? "Image position"
                    : "Transition position"
                }
                max={100}
                min={0}
                onValueChange={(values) => {
                  const position = values[0];
                  if (position !== undefined) {
                    playback.seek(
                      selected.start +
                        ((selected.end - selected.start) * position) / 100
                    );
                  }
                }}
                step={0.1}
                value={[progress * 100]}
              />
              <div className="flex justify-between gap-2">
                {[0, 25, 50, 75, 100].map((position) => (
                  <button
                    aria-label={`Inspect ${selected.kind} at ${position} percent`}
                    className="font-mono text-meta text-muted-foreground transition-colors hover:text-foreground"
                    key={position}
                    onClick={() =>
                      playback.seek(
                        selected.start +
                          ((selected.end - selected.start) * position) / 100
                      )
                    }
                    type="button"
                  >
                    {position}%
                  </button>
                ))}
              </div>
            </div>
          )}
          <ImageTransitionTimeline
            onSeek={playback.seek}
            onSelect={choose}
            segments={segments}
            sources={sources}
            time={playback.time}
          />
        </main>
        <ImageTransitionInspector
          fits={fits}
          moment={moment}
          onChange={change}
          onEditConnection={(edge) => {
            const segment = segments.find(
              (item) =>
                item.kind === "transition" &&
                (edge === "start"
                  ? item.to === selected?.from
                  : item.from === selected?.from)
            );
            if (segment) {
              choose(segment);
            }
          }}
          onEditImage={(id, nextMoment) => {
            const segment = segments.find(
              (item) => item.kind === "image" && item.from === id
            );
            if (segment) {
              choose(segment);
              setMoment(nextMoment);
              playback.seek(
                nextMoment === "start" ? segment.start : segment.end
              );
            }
          }}
          onMoment={inspectMoment}
          onPanel={setPanel}
          panel={panel}
          scene={value}
          selected={selected}
          sources={sources}
        />
      </div>
    </div>
  );
}
