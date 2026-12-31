import { AnimatePresence } from "motion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { observeAudioPlayback } from "@/components/AudioPlayer/observeAudioPlayback";
import { IconButton } from "@/components/Button";
import { Collapsible, CollapsibleTrigger } from "@/components/Collapsible";
import { ExpandBlock } from "@/components/ExpandBlock";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Slider } from "@/components/Slider";
import { ChevronDown, Pause, Play } from "@/icons";
import { AudioRangeWaveform } from "./AudioRangeWaveform";
import { AudioSpeedDisclosureContent } from "./AudioSpeedDisclosureContent";
import { AudioSpeedMixer } from "./AudioSpeedMixer";
import { AudioSpeedPreview } from "./AudioSpeedPreview";
import { analyzeSpeedTrack } from "./analyzeSpeedTrack";
import { audioSpeedFrameAt } from "./audioSpeedFrameAt";
import { audioSpeedMixKey } from "./audioSpeedMixKey";
import { buildAudioSpeedCurve } from "./buildAudioSpeedCurve";
import { BANDS, DEFAULT_AUDIO_SPEED_SETTINGS } from "./constants";
import { selectAudioWindow } from "./selectAudioWindow";
import type {
  AudioSpeedMedia,
  AudioSpeedRenderInput,
  AudioSpeedSettings,
  BandId,
  SpeedTrack,
} from "./types";

const MONITOR_OPTIONS = [
  { value: "full", label: "Full" },
  ...BANDS.map(({ id, label }) => ({ value: id, label })),
];

export type AudioSpeedEditorProps = {
  inputs?: ReactNode;
  audio?: AudioSpeedMedia;
  video?: AudioSpeedMedia;
  value: AudioSpeedSettings;
  onChange: (value: AudioSpeedSettings) => void;
  onRenderInputChange?: (input: AudioSpeedRenderInput | null) => void;
};

export function AudioSpeedEditor({
  inputs,
  audio,
  video,
  value,
  onChange,
  onRenderInputChange,
}: AudioSpeedEditorProps) {
  const rangeId = useId();
  const mixId = useId();
  const [rangeOpen, setRangeOpen] = useState(true);
  const [mixOpen, setMixOpen] = useState(true);
  const [waveformView, setWaveformView] = useState({ zoom: 1, anchor: 0.5 });
  const player = useRef<HTMLAudioElement>(null);
  const playRequested = useRef<symbol | null>(null);
  const monitor = useRef<{
    context: AudioContext;
    source: MediaElementAudioSourceNode;
    highpass: BiquadFilterNode;
    lowpass: BiquadFilterNode;
  } | null>(null);
  const [listening, setListening] = useState("full");
  const [audioState, setAudioState] = useState<{
    src: string;
    track?: SpeedTrack;
    error?: string;
  }>();
  const [videoState, setVideoState] = useState<{
    src: string | undefined;
    duration: number;
  }>();
  const [transport, setTransport] = useState<{
    src: string | undefined;
    ready: boolean;
    error?: string;
  }>();
  const [time, setTime] = useState(value.range.start);
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState("");
  const [solo, setSolo] = useState<BandId | null>(null);
  const src = audio?.src;
  const videoSrc = video?.src;
  const videoDuration =
    videoState?.src === videoSrc ? (videoState?.duration ?? 0) : 0;
  const setVideoDuration = useCallback(
    (duration: number) => setVideoState({ src: videoSrc, duration }),
    [videoSrc]
  );
  const activeAudio = audioState?.src === src ? audioState : undefined;
  const activeTransport = transport?.src === src ? transport : undefined;
  const track = activeAudio?.track;
  const selection = useMemo(
    () =>
      track &&
      selectAudioWindow(track.duration, videoDuration, value.range.start),
    [track, videoDuration, value.range.start]
  );
  const range = useMemo(
    () => selection || { start: value.range.start, end: value.range.start },
    [selection, value.range.start]
  );
  const { bands, reverseLimitMs } = value;
  const mixCurve = useMemo(
    () =>
      track && selection
        ? buildAudioSpeedCurve(
            track,
            { range: selection, bands, reverseLimitMs },
            videoDuration
          )
        : [],
    [track, selection, bands, reverseLimitMs, videoDuration]
  );
  const curve = useMemo(
    () =>
      solo && track && selection
        ? buildAudioSpeedCurve(
            track,
            {
              range: selection,
              bands: bands.filter((band) => band.id === solo),
              reverseLimitMs,
            },
            videoDuration
          )
        : mixCurve,
    [solo, track, selection, bands, reverseLimitMs, videoDuration, mixCurve]
  );
  const length = selection ? videoDuration : 0;
  const rangeStatus =
    activeTransport?.error ??
    (selection
      ? null
      : (activeAudio?.error ??
        (track && videoDuration > track.duration
          ? `Track is ${track.duration.toFixed(2)} s. Video needs ${videoDuration.toFixed(2)} s.`
          : track
            ? video
              ? "Waiting for video duration."
              : "Connect a video to set the length."
            : src
              ? "Reading the soundtrack…"
              : "Connect a soundtrack.")));
  const progress = Math.max(0, Math.min(length, time - range.start));
  const { index, position } = audioSpeedFrameAt(curve, length, progress);
  const ready = Boolean(selection && activeTransport?.ready);
  const mixKey = useMemo(() => audioSpeedMixKey(value), [value]);
  const renderInput = useMemo(
    () =>
      ready && src && videoSrc && selection
        ? {
            mixKey,
            audio: src,
            video: videoSrc,
            start: selection.start,
            duration: length,
            curve: mixCurve,
          }
        : null,
    [ready, mixKey, src, videoSrc, selection, length, mixCurve]
  );

  useEffect(() => {
    onRenderInputChange?.(renderInput);
  }, [onRenderInputChange, renderInput]);

  useEffect(() => {
    if (!src) {
      return;
    }
    const controller = new AbortController();
    analyzeSpeedTrack(src, controller.signal).then(
      (next) => {
        if (!controller.signal.aborted) {
          setAudioState({ src, track: next });
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setAudioState({ src, error: "The soundtrack could not be decoded." });
        }
      }
    );
    return () => controller.abort();
  }, [src]);

  useEffect(
    () => () => {
      monitor.current?.context.close().catch(() => undefined);
    },
    []
  );

  useEffect(() => {
    const element = player.current;
    return element ? observeAudioPlayback(element.ownerDocument) : undefined;
  }, []);

  useEffect(() => {
    if (!ready) {
      playRequested.current = null;
      player.current?.pause();
    }
  }, [ready]);

  useEffect(() => {
    const element = player.current;
    if (element && selection) {
      element.currentTime = selection.start;
      setTime(selection.start);
    }
  }, [selection]);

  useEffect(() => {
    if (!playing) {
      return;
    }
    let frame = 0;
    function tick() {
      const element = player.current;
      if (element && !element.paused) {
        if (element.currentTime >= range.end) {
          element.currentTime = range.start;
        }
        setTime(element.currentTime);
        frame = requestAnimationFrame(tick);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, range.start, range.end]);

  function seek(next: number) {
    if (player.current) {
      player.current.currentTime = next;
    }
    setTime(next);
  }

  function changeStart(start: number) {
    const next =
      track && selectAudioWindow(track.duration, videoDuration, start);
    if (!next || next.start === range.start) {
      return;
    }
    playRequested.current = null;
    player.current?.pause();
    seek(next.start);
    onChange({ ...value, range: next });
  }

  function startPlayback(element: HTMLAudioElement) {
    const request = Symbol("audio-speed-playback");
    playRequested.current = request;
    element.play().catch(() => {
      if (playRequested.current === request) {
        playRequested.current = null;
        setPlaying(false);
        setPlayError("The soundtrack could not start.");
      }
    });
  }

  function play() {
    const element = player.current;
    if (!(element && ready)) {
      return;
    }
    setPlayError("");
    if (!element.paused) {
      playRequested.current = null;
      element.pause();
      return;
    }
    if (element.currentTime < range.start || element.currentTime >= range.end) {
      seek(range.start);
    }
    monitor.current?.context.resume().catch(() => undefined);
    startPlayback(element);
  }

  function listen(next: string) {
    const element = player.current;
    if (!element) {
      return;
    }
    if (!monitor.current) {
      const context = new AudioContext();
      const source = context.createMediaElementSource(element);
      const highpass = new BiquadFilterNode(context, { type: "highpass" });
      const lowpass = new BiquadFilterNode(context, { type: "lowpass" });
      highpass.connect(lowpass).connect(context.destination);
      monitor.current = { context, source, highpass, lowpass };
    }
    const { context, source, highpass, lowpass } = monitor.current;
    const band = BANDS.find(({ id }) => id === next);
    source.disconnect();
    if (band) {
      highpass.frequency.value = band.low;
      lowpass.frequency.value = band.high;
      source.connect(highpass);
    } else {
      source.connect(context.destination);
    }
    context.resume().catch(() => undefined);
    setListening(next);
  }

  return (
    <div
      className="grid min-w-0 @min-[50rem]/node-card:grid-cols-2 @min-[50rem]/node-card:grid-rows-[auto_auto_1fr] @min-[50rem]/node-card:items-start gap-4 @min-[50rem]/node-card:gap-x-6"
      data-slot="audio-speed-editor"
    >
      {/* biome-ignore lint/a11y/useMediaCaption: this hidden audio transport is operated by the preview controls. */}
      <audio
        className="hidden"
        crossOrigin="anonymous"
        onCanPlay={() => setTransport({ src, ready: true })}
        onEnded={() => {
          if (playRequested.current && ready && player.current) {
            seek(range.start);
            startPlayback(player.current);
          }
        }}
        onError={() => {
          setTransport({
            src,
            ready: false,
            error: "The soundtrack could not be played.",
          });
        }}
        onLoadedMetadata={() => seek(range.start)}
        onPause={(event) => {
          setPlaying(false);
          setTime(event.currentTarget.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onTimeUpdate={({ currentTarget }) => {
          if (
            playRequested.current &&
            !currentTarget.paused &&
            currentTarget.currentTime >= range.end
          ) {
            seek(range.start);
          }
        }}
        preload="auto"
        ref={player}
        src={src}
      />
      {inputs}
      <section
        aria-label="Video preview"
        className="flex min-w-0 flex-col gap-3"
        data-slot="audio-speed-preview"
      >
        <AudioSpeedPreview
          key={video?.src}
          media={video}
          onDuration={setVideoDuration}
          position={position}
        />
        <fieldset
          aria-label="Playback timeline"
          className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2"
          data-slot="audio-speed-timeline"
        >
          <IconButton
            disabled={!ready}
            icon={playing ? Pause : Play}
            label={playing ? "Pause" : "Play"}
            onClick={play}
            size="md"
            variant="outline"
          />
          <div className="min-w-0">
            <Slider
              aria-label="Scrub playback timeline"
              disabled={!ready}
              formatValue={(at) => `${at.toFixed(2)} seconds`}
              max={length || 1}
              min={0}
              onValueChange={([at]) => {
                if (at !== undefined) {
                  seek(range.start + at);
                }
              }}
              scale={
                selection
                  ? {
                      mode: "major",
                      formatLabel: (at) => `${Number(at.toFixed(2))} s`,
                    }
                  : false
              }
              scalePosition="bottom"
              step={0.01}
              value={[progress]}
            />
          </div>
          <output
            aria-label="Elapsed time"
            aria-live="off"
            className="min-w-[6ch] self-end pb-0.5 pl-2 text-right font-mono text-meta text-muted-foreground tabular-nums"
          >
            {progress.toFixed(2)} s
          </output>
        </fieldset>
        <fieldset
          aria-label="Preview audio"
          className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3"
        >
          <span aria-hidden className="text-meta text-muted-foreground">
            Preview audio
          </span>
          <SegmentedControl
            disabled={!track}
            items={MONITOR_OPTIONS}
            onValueChange={listen}
            value={listening}
          />
        </fieldset>
        <AnimatePresence initial={false}>
          {playError && (
            <ExpandBlock key="play-error">
              <p className="text-destructive text-meta" role="alert">
                {playError}
              </p>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </section>
      <div
        className="min-w-0 border-border border-t pt-3"
        data-slot="audio-speed-selection"
      >
        <Collapsible onOpenChange={setRangeOpen} open={rangeOpen}>
          <CollapsibleTrigger
            aria-controls={rangeId}
            className="font-medium text-foreground text-sm normal-case tracking-normal"
          >
            <span>Audio selection</span>
            {selection && (
              <span className="ml-auto font-normal text-meta text-muted-foreground tabular-nums">
                {selection.start.toFixed(2)}–{selection.end.toFixed(2)} s ·{" "}
                {length.toFixed(2)} s
              </span>
            )}
            <ChevronDown aria-hidden size={14} />
          </CollapsibleTrigger>
          {rangeStatus && (
            <output className="mt-1 block text-meta text-muted-foreground tabular-nums">
              {rangeStatus}
            </output>
          )}
          <AudioSpeedDisclosureContent id={rangeId} open={rangeOpen}>
            <AnimatePresence initial={false}>
              {track && selection && (
                <ExpandBlock key="waveform">
                  <div className="pt-2">
                    <AudioRangeWaveform
                      duration={track.duration}
                      key={src}
                      onStartChange={changeStart}
                      onViewChange={setWaveformView}
                      peaks={track.peaks}
                      range={selection}
                      time={range.start + progress}
                      view={waveformView}
                      windowLength={videoDuration}
                    />
                  </div>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </AudioSpeedDisclosureContent>
        </Collapsible>
      </div>
      <div
        className="@min-[50rem]/node-card:col-start-2 @min-[50rem]/node-card:row-span-3 @min-[50rem]/node-card:row-start-1 min-w-0 border-border border-t @min-[50rem]/node-card:border-t-0 @min-[50rem]/node-card:pt-0 pt-3"
        data-slot="audio-speed-band-mix"
      >
        <Collapsible onOpenChange={setMixOpen} open={mixOpen}>
          <CollapsibleTrigger
            aria-controls={mixId}
            className="font-medium text-foreground text-sm normal-case tracking-normal"
          >
            Band mix
            <ChevronDown aria-hidden size={14} />
          </CollapsibleTrigger>
          <AudioSpeedDisclosureContent id={mixId} open={mixOpen}>
            <div className="pt-3">
              <AudioSpeedMixer
                curve={curve}
                index={index}
                onChange={onChange}
                onReset={() => {
                  setSolo(null);
                  onChange({
                    ...value,
                    range,
                    bands: DEFAULT_AUDIO_SPEED_SETTINGS.bands,
                    reverseLimitMs: DEFAULT_AUDIO_SPEED_SETTINGS.reverseLimitMs,
                  });
                }}
                onSolo={setSolo}
                solo={solo}
                value={{ ...value, range }}
              />
            </div>
          </AudioSpeedDisclosureContent>
        </Collapsible>
      </div>
    </div>
  );
}
