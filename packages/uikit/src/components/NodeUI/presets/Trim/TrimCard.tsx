import { AnimatePresence, useMotionValue } from "motion/react";
import {
  type ComponentProps,
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAudioPlayback } from "@/components/AudioPlayer/useAudioPlayback/useAudioPlayback";
import { Collapsible, CollapsibleTrigger } from "@/components/Collapsible";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Input } from "@/components/Input";
import { Node } from "@/components/NodeUI/Node";
import { MediaRenderer } from "@/components/NodeUI/presets/ViewerNode/renderers/MediaRenderer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { Slider } from "@/components/Slider";
import { ChevronDown, Pause, Play, Volume2, VolumeX } from "@/icons";
import { TRIM_IN, TRIM_OUT } from "./constants";
import { TrimStoryAudioTimeline } from "./TrimStoryAudioTimeline";
import { TrimStoryFilmstrip } from "./TrimStoryFilmstrip";
import {
  type TrimEdge,
  type TrimRange,
  TrimStoryTimeline,
} from "./TrimStoryTimeline";
import { trimRange } from "./trimRange";

const readoutClass = "font-mono text-meta text-muted-foreground tabular-nums";

export type TrimMediaKind = "audio" | "video";

export function TrimCard({
  source,
  inputWired = Boolean(source),
  range,
  onRangeChange,
  render,
  naming,
  headerActions,
  lifted,
}: {
  source?: {
    kind: TrimMediaKind;
    src: string;
    name: string;
    durationSeconds?: number;
  };
  inputWired?: boolean;
  range: TrimRange | null;
  onRangeChange: (value: TrimRange) => void;
  render: {
    state: "idle" | "ready" | "running" | "complete";
    canRun: boolean;
    stale?: boolean;
    output?: { kind: TrimMediaKind; durationSeconds: number };
    error?: string | null;
    run: () => void;
    stop?: () => void;
  };
  naming?: ComponentProps<typeof Node.Title>;
  headerActions?: ReactNode;
  lifted?: boolean;
}) {
  const isAudio = source?.kind === "audio";
  const step = isAudio ? 0.001 : 0.01;
  const digits = isAudio ? 3 : 2;
  const audio = useAudioPlayback(isAudio ? (source?.src ?? "") : "");
  const playbackTime = useMotionValue(0);
  const video = useRef<HTMLVideoElement | null>(null);
  const audition = useRef<{ frame: number; media: HTMLMediaElement } | null>(
    null
  );
  const pendingVideoPlay = useRef(false);
  const videoFrame = useRef<number | null>(null);
  const previewId = useId();
  const [durationVideo, setDurationVideo] = useState(0);
  const [filmstripError, setFilmstripError] = useState(false);
  const [waveformError, setWaveformError] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(!isAudio);
  const [auditioning, setAuditioning] = useState(false);
  const sourceUrl = source?.src;
  const seconds =
    source?.durationSeconds ?? (isAudio ? audio.state.duration : durationVideo);
  const selectedRange = source && trimRange(source.kind, seconds, range);
  const ready = Boolean(selectedRange);
  const duration = ready ? seconds : 1;
  const [start, end] = selectedRange || [0, duration];
  const warning =
    render.error ||
    (isAudio && audio.state.error) ||
    (filmstripError
      ? "Video filmstrip unavailable. Use the preview to check the source."
      : waveformError
        ? "Waveform unavailable. You can still play and trim audio."
        : null);

  const stopAudition = useCallback(() => {
    pendingVideoPlay.current = false;
    if (audition.current) {
      cancelAnimationFrame(audition.current.frame);
      audition.current.media.pause();
      audition.current = null;
    }
  }, []);
  useEffect(() => stopAudition, [stopAudition]);
  useLayoutEffect(() => {
    stopAudition();
    video.current = null;
    videoFrame.current = null;
    setDurationVideo(0);
    setPreviewOpen(!isAudio);
    setAuditioning(false);
    setFilmstripError(false);
    setWaveformError(false);
  }, [sourceUrl, isAudio, stopAudition]);
  const onFilmstripError = useCallback(() => setFilmstripError(true), []);
  const onWaveformError = useCallback(() => setWaveformError(true), []);

  function auditionRange(
    media: HTMLMediaElement,
    play: () => Promise<void>,
    [from, to]: TrimRange
  ) {
    media.currentTime = from;
    if (isAudio) {
      playbackTime.set(from);
    }
    const request = { frame: 0, media };
    audition.current = request;
    setAuditioning(true);

    const tick = () => {
      if (audition.current !== request) {
        return;
      }
      if (media.paused || media.currentTime >= to) {
        if (media.currentTime >= to) {
          media.currentTime = to;
        }
        stopAudition();
        setAuditioning(false);
      } else {
        if (isAudio) {
          playbackTime.set(media.currentTime);
        }
        request.frame = requestAnimationFrame(tick);
      }
    };
    play().then(
      () => {
        if (audition.current === request) {
          request.frame = requestAnimationFrame(tick);
        }
      },
      () => {
        if (audition.current === request) {
          stopAudition();
          setAuditioning(false);
        }
      }
    );
  }

  function toggleAudition() {
    if (auditioning) {
      stopAudition();
      setAuditioning(false);
      return;
    }
    if (isAudio && audio.ref.current) {
      auditionRange(audio.ref.current, audio.toggle, [start, end]);
    } else if (video.current?.isConnected && video.current.readyState >= 1) {
      const media = video.current;
      setPreviewOpen(true);
      auditionRange(media, () => media.play(), [start, end]);
    } else {
      pendingVideoPlay.current = true;
      setAuditioning(true);
      setPreviewOpen(true);
    }
  }

  function changeRange(next: TrimRange, edge: TrimEdge) {
    stopAudition();
    setAuditioning(false);
    onRangeChange(next);
    if (!isAudio) {
      videoFrame.current = next[edge];
      if (previewOpen && video.current?.isConnected) {
        video.current.currentTime = next[edge];
      }
    }
  }

  const outputKind = render.output?.kind ?? source?.kind;
  const typeLabel =
    outputKind === "audio"
      ? "Audio"
      : outputKind === "video"
        ? "Video"
        : "Result";
  return (
    <Node
      className="w-[min(24rem,calc(100vw-2rem))]"
      lifted={lifted}
      state={render.state}
    >
      <Node.Header>
        <Node.Status />
        <Node.Title {...naming}>Trim</Node.Title>
        {headerActions}
      </Node.Header>
      <Node.Section>
        <div className="nodrag nokey nopan grid">
          <Node.Row
            binding={inputWired ? "wired" : "inline"}
            handleId={TRIM_IN}
            label="Source"
            labelVisibility={source ? "sr-only" : undefined}
            required
            socketState={inputWired ? "wired" : "idle"}
            wiredValue={source?.name}
            {...(source
              ? { shape: "diamond", subtype: source.kind }
              : { shape: "hexagon", subtype: "polymorphic" })}
          />
          <AnimatePresence initial={false}>
            {source && (
              <ExpandBlock className="pt-3.5" key="trim-source">
                <div className="grid gap-3.5" key={source.src}>
                  {isAudio ? (
                    <audio
                      aria-label={source.name}
                      preload="metadata"
                      ref={audio.ref}
                      src={source.src}
                    >
                      <track
                        kind="captions"
                        label="Captions"
                        src="data:text/vtt,WEBVTT"
                        srcLang="en"
                      />
                    </audio>
                  ) : (
                    <Collapsible
                      onOpenChange={(open) => {
                        if (!open) {
                          stopAudition();
                          video.current?.pause();
                          setAuditioning(false);
                        }
                        setPreviewOpen(open);
                      }}
                      open={previewOpen}
                    >
                      <CollapsibleTrigger aria-controls={previewId}>
                        Video preview
                        <ChevronDown aria-hidden size={14} />
                      </CollapsibleTrigger>
                      <AnimatePresence initial={false}>
                        {previewOpen && (
                          <ExpandBlock key="video-preview">
                            <section
                              aria-label="Video preview"
                              className="flex h-51 items-center justify-center pt-3 [&_video]:max-h-full"
                              id={previewId}
                              onLoadedMetadataCapture={(event) => {
                                if (event.target instanceof HTMLVideoElement) {
                                  const media = event.target;
                                  video.current = media;
                                  setDurationVideo(media.duration);
                                  if (pendingVideoPlay.current) {
                                    pendingVideoPlay.current = false;
                                    auditionRange(media, () => media.play(), [
                                      start,
                                      end,
                                    ]);
                                  } else {
                                    media.currentTime =
                                      videoFrame.current ?? start;
                                  }
                                }
                              }}
                            >
                              <MediaRenderer
                                value={source}
                                videoControls={false}
                              />
                            </section>
                          </ExpandBlock>
                        )}
                      </AnimatePresence>
                    </Collapsible>
                  )}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center">
                    <span className={readoutClass}>
                      {ready ? `${duration.toFixed(digits)} s source` : "—"}
                    </span>
                    <Node.Action
                      aria-label={
                        auditioning ? "Pause audition" : "Play selection"
                      }
                      className="w-16 bg-glass-inset-bg px-1.5 text-foreground"
                      disabled={!ready}
                      onClick={toggleAudition}
                      shape="text"
                    >
                      {auditioning ? (
                        <Pause aria-hidden />
                      ) : (
                        <Play aria-hidden />
                      )}
                      {auditioning ? "Pause" : "Play"}
                    </Node.Action>
                    {isAudio && (
                      <div className="justify-self-end">
                        <Popover>
                          <PopoverTrigger asChild>
                            <Node.Action aria-label="Volume">
                              {audio.state.muted ? (
                                <VolumeX aria-hidden />
                              ) : (
                                <Volume2 aria-hidden />
                              )}
                            </Node.Action>
                          </PopoverTrigger>
                          <PopoverContent
                            align="end"
                            className="grid w-52 gap-1"
                          >
                            <span className="text-xs">Volume</span>
                            <Slider
                              aria-label="Audio volume"
                              max={1}
                              onValueChange={([value]) => {
                                if (value !== undefined && audio.ref.current) {
                                  audio.ref.current.muted = false;
                                  audio.setVolume(value);
                                }
                              }}
                              step={0.05}
                              value={[
                                audio.state.muted ? 0 : audio.state.volume,
                              ]}
                            />
                            <Node.Action
                              onClick={() => {
                                if (audio.ref.current) {
                                  audio.ref.current.muted = !audio.state.muted;
                                }
                              }}
                              shape="text"
                            >
                              {audio.state.muted ? "Unmute" : "Mute"}
                            </Node.Action>
                          </PopoverContent>
                        </Popover>
                      </div>
                    )}
                  </div>
                  {isAudio ? (
                    <TrimStoryAudioTimeline
                      disabled={!ready}
                      duration={duration}
                      onChange={changeRange}
                      onError={onWaveformError}
                      playbackTime={playbackTime}
                      playing={auditioning && !audio.state.paused}
                      range={[start, end]}
                      src={source.src}
                    />
                  ) : (
                    <TrimStoryTimeline
                      disabled={!ready}
                      duration={duration}
                      onChange={changeRange}
                      range={[start, end]}
                      step={step}
                      visual={
                        <TrimStoryFilmstrip
                          onDuration={setDurationVideo}
                          onError={onFilmstripError}
                          src={source.src}
                        />
                      }
                    />
                  )}
                  <div className="flex items-center justify-center gap-2 text-meta text-muted-foreground">
                    {(["Start", "End"] satisfies string[]).map((label) => {
                      const index = label === "Start" ? 0 : 1;
                      const value = index === 0 ? start : end;
                      return (
                        <Fragment key={label}>
                          {index === 1 && <span aria-hidden="true">:</span>}
                          <label className="flex items-center gap-2 whitespace-nowrap">
                            {label}
                            <Input
                              aria-label={`${label} time in seconds`}
                              className="h-7 w-[calc(5ch+1rem+2px)] px-2 tabular-nums"
                              defaultValue={value.toFixed(digits)}
                              disabled={!ready}
                              inputMode="decimal"
                              key={value}
                              onBlur={(event) => {
                                const field = event.currentTarget;
                                const entered = field.value
                                  .trim()
                                  .replace(",", ".");
                                const requested = Number(entered);
                                const next =
                                  entered && Number.isFinite(requested)
                                    ? index === 0
                                      ? Math.max(
                                          0,
                                          Math.min(
                                            end - step,
                                            Number(requested.toFixed(digits))
                                          )
                                        )
                                      : Math.max(
                                          start + step,
                                          Math.min(
                                            duration,
                                            Number(requested.toFixed(digits))
                                          )
                                        )
                                    : value;
                                field.value = next.toFixed(digits);
                                if (next !== value) {
                                  const range: TrimRange =
                                    index === 0 ? [next, end] : [start, next];
                                  changeRange(range, index);
                                }
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  event.currentTarget.value =
                                    value.toFixed(digits);
                                }
                                if (
                                  event.key === "Enter" ||
                                  event.key === "Escape"
                                ) {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  event.currentTarget.blur();
                                }
                              }}
                              title={value.toFixed(digits)}
                              type="text"
                            />
                          </label>
                        </Fragment>
                      );
                    })}
                  </div>
                </div>
              </ExpandBlock>
            )}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {warning && (
              <ExpandBlock className="pt-3.5" key="media-warning">
                <Node.StatusPanel role="status" tone="warning">
                  {warning}
                </Node.StatusPanel>
              </ExpandBlock>
            )}
          </AnimatePresence>
        </div>
      </Node.Section>
      <Node.Section className="border-border border-t">
        <Node.OutputRow
          handleId={TRIM_OUT}
          isConnectable={Boolean(render.output)}
          label={
            render.output
              ? `${typeLabel} · ${render.output.durationSeconds.toFixed(digits)} s`
              : typeLabel
          }
          socketState={render.output ? "wired" : "idle"}
          {...(outputKind
            ? { shape: "diamond", subtype: outputKind }
            : { shape: "hexagon", subtype: "polymorphic" })}
        />
      </Node.Section>
      <Node.RunFooter
        canRun={ready && render.canRun}
        isRunning={render.state === "running"}
        leading={
          <span aria-live="polite" className={readoutClass}>
            {render.state === "running"
              ? "Rendering…"
              : render.stale
                ? "Render to update"
                : ready
                  ? `${(end - start).toFixed(digits)} s kept`
                  : inputWired
                    ? "Waiting for source…"
                    : "Connect audio or video"}
          </span>
        }
        onRun={render.run}
        onStop={render.stop}
        runLabel="Render"
      />
    </Node>
  );
}
