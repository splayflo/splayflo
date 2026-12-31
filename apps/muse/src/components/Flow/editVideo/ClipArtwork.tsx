import { cn } from "@splayflo/uikit";
import * as React from "react";
import type { TimelineArt } from "./types";

/** A bounded raster for pictures and a resolution-independent waveform.
 * Peeking, scrubbing and playback do not touch these drawing surfaces. */
export const ClipArtwork = React.memo(function ClipArtwork({
  art,
  offset = 0,
  length = 1,
  width,
  fullWidth = width,
  inset = 0,
  video,
  muted = false,
  gain = 1,
  fadeIn = 0,
  fadeOut = 0,
}: {
  art?: TimelineArt;
  offset?: number;
  length?: number;
  width: number;
  fullWidth?: number;
  inset?: number;
  video: boolean;
  muted?: boolean;
  gain?: number;
  fadeIn?: number;
  fadeOut?: number;
}) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const frames = art?.frames;
  const peaks = art?.peaks;
  const size = Math.max(1, Math.min(4096, Math.round(width)));
  React.useLayoutEffect(() => {
    const canvas = ref.current;
    if (!(canvas && frames?.length)) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    // Anchor the tiles to the entire cut, so changing the visible window
    // never shifts them or stretches a short sample across a long clip.
    const height = canvas.height / 2;
    const target = Math.max(1, (height * frames[0].width) / frames[0].height);
    const count = Math.max(1, Math.round(fullWidth / target));
    const step = fullWidth / count;
    ctx.setTransform(canvas.width / width, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const stop = Math.min(count, Math.ceil((inset + width) / step));
    for (let i = Math.floor(inset / step); i < stop; i++) {
      const index = Math.min(
        frames.length - 1,
        Math.floor((offset + length * (i / count)) * frames.length)
      );
      const frame = frames[index];
      const factor = Math.min(step / frame.width, height / frame.height);
      const w = frame.width * factor,
        h = frame.height * factor;
      ctx.drawImage(
        frame,
        i * step - inset + (step - w) / 2,
        (height - h) / 2,
        w,
        h
      );
    }
  }, [frames, offset, length, fullWidth, inset, width]);
  const path = React.useMemo(() => {
    if (!peaks?.length || muted) {
      return "";
    }
    const parts: string[] = [];
    for (let x = 1; x < size; x += 2) {
      const phase = (inset + width * (x / size)) / fullWidth;
      const next = Math.min(1, (inset + width * ((x + 2) / size)) / fullWidth);
      const start = Math.floor((offset + length * phase) * peaks.length);
      const end = Math.max(
        start + 1,
        Math.ceil((offset + length * next) * peaks.length)
      );
      let peak = 0;
      for (let i = start; i < end && i < peaks.length; i++) {
        peak = Math.max(peak, peaks[i]);
      }
      const level = Math.min(
        1,
        fadeIn ? phase / fadeIn : 1,
        fadeOut ? (1 - phase) / fadeOut : 1
      );
      const h = Math.min(15, Math.max(0.7, peak * gain * level * 18));
      parts.push(`M${x} ${(16 - h).toFixed(1)}V${(16 + h).toFixed(1)}`);
    }
    return parts.join("");
  }, [
    size,
    offset,
    length,
    peaks,
    gain,
    muted,
    fadeIn,
    fadeOut,
    width,
    inset,
    fullWidth,
  ]);
  return (
    <>
      {video && (
        <canvas
          className="absolute inset-0 h-full w-full rounded-b-sm"
          height={fullWidth > 20 ? 78 : 110}
          ref={ref}
          width={size * 2}
        />
      )}
      {path && (
        <svg
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 w-full rounded-b-sm",
            video ? "h-3 bg-black/55 text-white/85" : "h-full text-(--teal-11)"
          )}
          preserveAspectRatio="none"
          viewBox={`0 0 ${size} 32`}
        >
          <path d={path} stroke="currentColor" strokeWidth="1.25" />
        </svg>
      )}
    </>
  );
});
