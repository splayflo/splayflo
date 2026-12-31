import { AnimatePresence } from "motion/react";
import { Button } from "@/components/Button";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Skeleton } from "@/components/NodeUI/Skeleton";
import { Slider } from "@/components/Slider";
import { Pause, Play, Repeat, Volume2, VolumeX } from "@/icons";
import { cn } from "@/utils/cn";
import { useAudioPlayback } from "./useAudioPlayback/useAudioPlayback";
import { useAudioWaveform } from "./useAudioWaveform/useAudioWaveform";

function timeLabel(seconds: number): string {
  return Number.isFinite(seconds)
    ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
    : "—:—";
}
/** Shared imported/generated audio controls. All playback state stays local. */
export function AudioPlayer({ src, name }: { src: string; name?: string }) {
  const { ref, state, toggle, seek, setVolume, loop } = useAudioPlayback(src);
  const wave = useAudioWaveform(src);
  const ready = Number.isFinite(state.duration);
  const time = ready ? Math.min(state.time, state.duration) : 0;
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Delegate player events to isolate canvas shortcuts.
    <fieldset
      aria-label="Audio player"
      className="nodrag nopan nowheel flex w-full min-w-0 flex-col gap-3 rounded-media border border-glass-inset-border bg-glass-inset-bg p-3"
      data-slot="audio-player"
      onKeyDown={(event) => {
        if (event.key !== "Escape") {
          event.stopPropagation();
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <audio
        aria-label={name ?? "Audio"}
        key={src}
        preload="metadata"
        ref={ref}
        src={src}
      >
        <track
          kind="captions"
          label="Captions"
          src="data:text/vtt,WEBVTT"
          srcLang="en"
        />
      </audio>
      {name ? <p className="wrap-anywhere text-sm">{name}</p> : null}
      <div className="relative flex h-16 items-center rounded-field bg-background/40">
        {wave.peaks ? (
          <svg
            aria-hidden="true"
            className="h-full w-full text-muted-foreground"
            preserveAspectRatio="none"
            viewBox={`0 0 ${wave.peaks.length} 64`}
          >
            <path
              d={wave.peaks
                .map(
                  (peak, index) =>
                    `M${index + 0.5},${32 - peak * 30}V${32 + peak * 30}`
                )
                .join(" ")}
              stroke="currentColor"
              strokeWidth={0.6}
            />
            <line
              stroke="currentColor"
              strokeWidth={1}
              x1={ready ? (state.time / state.duration) * wave.peaks.length : 0}
              x2={ready ? (state.time / state.duration) * wave.peaks.length : 0}
              y1={0}
              y2={64}
            />
          </svg>
        ) : (
          <>
            <Skeleton
              className="absolute inset-0"
              pace={wave.error ? "still" : "busy"}
            />
            <p className="relative px-2 text-muted-foreground text-xs">
              {wave.error
                ? "Waveform unavailable; playback and seeking remain available."
                : "Loading waveform…"}
            </p>
          </>
        )}
      </div>
      <Slider
        aria-disabled={!ready || undefined}
        aria-label="Seek audio"
        disabled={!ready}
        formatValue={(value) =>
          `${timeLabel(value)} of ${timeLabel(state.duration)}`
        }
        max={ready ? state.duration : 1}
        onValueChange={([value]) => {
          if (value !== undefined) {
            seek(value);
          }
        }}
        step={0.01}
        value={[time]}
      />
      <div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          <Button
            aria-label={state.paused ? "Play audio" : "Pause audio"}
            className="size-8 p-0"
            onClick={() => {
              toggle().catch(() => undefined);
            }}
            size="sm"
            variant="ghost"
          >
            {state.paused ? <Play /> : <Pause />}
          </Button>
          <span className="mr-auto text-xs tabular-nums">
            {timeLabel(state.time)} / {timeLabel(state.duration)}
          </span>
          <Button
            aria-label={state.muted ? "Unmute audio" : "Mute audio"}
            className="size-8 p-0"
            onClick={() => {
              if (ref.current) {
                ref.current.muted = !ref.current.muted;
              }
            }}
            size="sm"
            variant="ghost"
          >
            {state.muted ? <VolumeX /> : <Volume2 />}
          </Button>
          <Slider
            aria-label="Audio volume"
            className="min-w-18 max-w-24 flex-1"
            formatValue={(value) => `${Math.round(value * 100)}%`}
            max={1}
            onValueChange={([value]) => {
              if (value !== undefined) {
                setVolume(value);
              }
            }}
            step={0.01}
            value={[state.volume]}
          />
          <Button
            aria-label="Loop playback"
            aria-pressed={state.loop}
            className="size-8 p-0"
            onClick={loop}
            size="sm"
            variant="ghost"
          >
            <Repeat
              className={cn("transition-colors", state.loop && "text-primary")}
            />
          </Button>
        </div>
        <AnimatePresence initial={false}>
          {state.error ? (
            <ExpandBlock className="pt-3" key="playback-error" reveal="whole">
              <p className="text-destructive text-xs" role="alert">
                {state.error}
              </p>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </div>
    </fieldset>
  );
}
