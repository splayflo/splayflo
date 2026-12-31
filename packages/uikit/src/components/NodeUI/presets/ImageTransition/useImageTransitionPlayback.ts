import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionReduced } from "@/motion";

export function useImageTransitionPlayback(duration: number, initialTime = 0) {
  const [time, setTime] = useState(initialTime);
  const [playing, setPlaying] = useState(false);
  const [range, setRange] = useState<{
    start: number;
    end: number;
    repeat: boolean;
  } | null>(null);
  const position = useRef(initialTime);
  const reduced = useMotionReduced();
  const seek = useCallback(
    (next: number) => {
      setPlaying(false);
      setRange(null);
      position.current = Math.max(0, Math.min(duration, next));
      setTime(position.current);
    },
    [duration]
  );
  const pause = useCallback(() => setPlaying(false), []);
  useEffect(() => {
    if (reduced) {
      setPlaying(false);
    }
    if (!playing || reduced) {
      return;
    }
    const end = Math.min(duration, range?.end ?? duration);
    if (position.current >= end) {
      position.current = range?.start ?? 0;
      setTime(position.current);
    }
    let frame = 0;
    let previous: number | null = null;
    const tick = (now: number) => {
      if (previous !== null) {
        const next = position.current + (now - previous) / 1000;
        const start = range?.start ?? 0;
        position.current =
          range?.repeat && end > start
            ? start + ((next - start) % (end - start))
            : Math.min(end, next);
        setTime(position.current);
      }
      previous = now;
      if (position.current >= end) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, playing, reduced, range]);
  useEffect(() => {
    if (position.current > duration) {
      seek(duration);
    }
  }, [duration, seek]);
  return {
    time: Math.min(time, duration),
    playing,
    reduced,
    seek,
    pause,
    playSegment: (start: number, end: number, repeat = false) => {
      if (reduced || end <= start) {
        return;
      }
      position.current = Math.max(0, Math.min(duration, start));
      setTime(position.current);
      setRange({
        start: position.current,
        end: Math.min(duration, end),
        repeat,
      });
      setPlaying(true);
    },
    toggle: () => {
      if (!reduced && duration > 0) {
        setRange(null);
        setPlaying((current) => !current);
      }
    },
  };
}
