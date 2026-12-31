import { ExpandBlock, Node, Slider } from "@splayflo/uikit";
import { LoaderCircle } from "@splayflo/uikit/icons";
import { AnimatePresence } from "motion/react";
import * as React from "react";

export function CaptureVideoPreview({
  src,
  disabled,
  saving,
  onCapture,
}: {
  src: string;
  disabled: boolean;
  saving: boolean;
  onCapture: (video: HTMLVideoElement) => Promise<void>;
}) {
  const video = React.useRef<HTMLVideoElement>(null);
  const [state, setState] = React.useState({
    durationSeconds: 0,
    time: 0,
    ready: false,
    playing: false,
    error: false,
  });
  const [playFailed, setPlayFailed] = React.useState(false);

  function read() {
    const element = video.current;
    if (!element) {
      return;
    }
    setState({
      durationSeconds: Number.isFinite(element.duration) ? element.duration : 0,
      time: element.currentTime,
      ready:
        !(element.seeking || element.error) &&
        element.readyState >= element.HAVE_CURRENT_DATA &&
        element.videoWidth > 0,
      playing: !(element.paused || element.ended),
      error: Boolean(element.error),
    });
  }

  function toggle() {
    const element = video.current;
    if (!element) {
      return;
    }
    setPlayFailed(false);
    if (element.paused) {
      element.play().catch(() => setPlayFailed(true));
    } else {
      element.pause();
    }
    read();
  }

  function seek([value]: number[]) {
    const element = video.current;
    if (element && value !== undefined && Number.isFinite(value)) {
      element.pause();
      element.currentTime = value;
      read();
    }
  }

  function capture() {
    const element = video.current;
    if (element && state.ready && !disabled && !saving) {
      onCapture(element).catch(() => undefined);
    }
  }

  return (
    <div className="nodrag nopan nowheel flex flex-col gap-2">
      <video
        aria-label="Source video preview"
        className="aspect-video w-full rounded-field bg-black object-contain"
        muted
        onCanPlay={read}
        onDurationChange={read}
        onEmptied={read}
        onEnded={read}
        onError={read}
        onLoadedData={read}
        onLoadedMetadata={read}
        onPause={read}
        onPlay={read}
        onSeeked={read}
        onSeeking={read}
        onTimeUpdate={read}
        onWaiting={read}
        playsInline
        preload="auto"
        ref={video}
        src={src}
      />
      <div className="flex items-center justify-between gap-2">
        <Node.Action
          disabled={state.durationSeconds === 0 || state.error}
          onClick={toggle}
          shape="text"
        >
          {state.playing ? "Pause" : "Play"}
        </Node.Action>
        <span className="text-meta text-muted-foreground tabular-nums">
          {state.time.toFixed(3)} / {state.durationSeconds.toFixed(3)} s
        </span>
      </div>
      <Slider
        aria-label="Video playhead"
        disabled={state.durationSeconds === 0 || state.error || saving}
        handle="playhead"
        max={state.durationSeconds || 1}
        min={0}
        onValueChange={seek}
        step={0.001}
        value={[state.time]}
      />
      <Node.Action
        aria-busy={saving}
        disabled={disabled || !state.ready || saving}
        onClick={capture}
        shape="text"
      >
        {saving && (
          <LoaderCircle
            aria-hidden
            className="animate-spin motion-reduce:animate-none"
          />
        )}
        {saving ? "Saving…" : "Capture"}
      </Node.Action>
      <AnimatePresence initial={false}>
        {(state.error || playFailed) && (
          <ExpandBlock key="decode-error">
            <Node.StatusPanel tone="warning">
              This browser could not play the video.
            </Node.StatusPanel>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </div>
  );
}
