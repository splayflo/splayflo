import { cancelFrame, frame as frameLoop } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { advancePlayhead } from "@/components/NodeUI/presets/utils/advancePlayhead";

/**
 * The preview's playhead, in seconds of the shot. Motion's frame loop moves it
 * only while the card plays on screen, and it wraps at the end; `seek` puts it
 * anywhere in the shot. Editing never moves it, so a keyframe edited under the
 * playhead stays in view.
 */
export function useMovePlayback({
  length,
  playing,
  visible,
}: {
  length: number;
  playing: boolean;
  visible: boolean;
}): { time: number; seek: (seconds: number) => void } {
  const [time, setTime] = useState(0);
  const latest = useRef(length);
  useLayoutEffect(() => {
    latest.current = length;
  });
  const advancing = playing && visible;
  useEffect(() => {
    if (!advancing) {
      return;
    }
    const advance = ({ delta }: { delta: number }) =>
      setTime((current) => advancePlayhead(current, delta, latest.current));
    frameLoop.update(advance, true);
    return () => cancelFrame(advance);
  }, [advancing]);
  const seek = useCallback((seconds: number) => {
    setTime(Math.min(latest.current, Math.max(0, seconds)));
  }, []);
  return { time: Math.min(time, length), seek };
}
