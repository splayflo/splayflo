import { AnimatePresence } from "motion/react";
import { useAudioPlayback } from "@/components/AudioPlayer/useAudioPlayback/useAudioPlayback";
import { useAudioWaveform } from "@/components/AudioPlayer/useAudioWaveform/useAudioWaveform";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { Skeleton } from "@/components/NodeUI/Skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { Slider } from "@/components/Slider";
import { Ellipsis, Pause, Play, Volume2, VolumeX } from "@/icons";
import { AudioWaveform } from "./AudioWaveform";
import { formatDuration } from "./formatDuration";

export function AudioSourcePlayer({
  name,
  src,
  scrubOnly = false,
}: {
  name: string;
  src: string;
  scrubOnly?: boolean;
}) {
  const { ref, state, toggle, seek, loop } = useAudioPlayback(src);
  const { peaks, error: waveformError } = useAudioWaveform(src);
  const ready = Number.isFinite(state.duration);
  const duration = ready ? state.duration : 1;
  const time = Math.min(state.time, duration);

  return (
    <div className="nodrag nopan grid gap-1" data-slot="audio-source-player">
      <audio aria-label={name} key={src} preload="metadata" ref={ref} src={src}>
        <track
          kind="captions"
          label="Captions"
          src="data:text/vtt,WEBVTT"
          srcLang="en"
        />
      </audio>
      <div className="rounded-field border border-glass-inset-border bg-glass-inset-bg">
        <Slider
          aria-label="Seek audio"
          dir="ltr"
          disabled={!ready}
          formatValue={(value) =>
            `${value.toFixed(1)} of ${duration.toFixed(1)} seconds`
          }
          handle="playhead"
          max={duration}
          onValueChange={([value]) => {
            if (value !== undefined) {
              seek(value);
            }
          }}
          step={0.1}
          trackVisual={
            peaks?.length ? (
              <AudioWaveform peaks={peaks} progress={time / duration} />
            ) : (
              !(waveformError || peaks) && (
                <Skeleton
                  className="absolute inset-x-0 inset-y-2"
                  pace="busy"
                />
              )
            )
          }
          value={[time]}
        />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <p className="font-mono text-meta text-muted-foreground tabular-nums">
          {formatDuration(state.time * 1000)} /{" "}
          {ready ? formatDuration(state.duration * 1000) : "—:—"}
        </p>
        <Node.Action
          aria-label={state.paused ? "Play audio" : "Pause audio"}
          className="w-16 bg-glass-inset-bg px-1.5 text-foreground"
          disabled={scrubOnly || !ready}
          onClick={toggle}
          shape="text"
        >
          {state.paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          {state.paused ? "Play" : "Pause"}
        </Node.Action>
        <div className="flex items-center justify-end">
          <Popover>
            <PopoverTrigger asChild>
              <Node.Action aria-label="Volume">
                {state.muted ? (
                  <VolumeX aria-hidden />
                ) : (
                  <Volume2 aria-hidden />
                )}
              </Node.Action>
            </PopoverTrigger>
            <PopoverContent align="end" className="grid w-52 gap-1">
              <span className="text-foreground text-xs">Volume</span>
              <Slider
                aria-label="Audio volume"
                max={1}
                onValueChange={([value]) => {
                  if (ref.current && value !== undefined) {
                    ref.current.volume = value;
                    ref.current.muted = false;
                  }
                }}
                step={0.05}
                value={[state.muted ? 0 : state.volume]}
              />
              <Node.Action
                onClick={() => {
                  if (ref.current) {
                    ref.current.muted = !state.muted;
                  }
                }}
                shape="text"
              >
                {state.muted ? "Unmute" : "Mute"}
              </Node.Action>
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Node.Action aria-label="Audio options">
                <Ellipsis aria-hidden />
              </Node.Action>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuCheckboxItem
                checked={state.loop}
                onCheckedChange={loop}
              >
                Loop playback
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem asChild>
                <a download={name} href={src}>
                  Download audio
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {state.error ? (
          <ExpandBlock key="playback-error" reveal="whole">
            <Node.StatusPanel role="alert" tone="danger">
              {state.error}
            </Node.StatusPanel>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
