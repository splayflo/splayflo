import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { advancePlayhead } from "@/components/NodeUI/presets/utils/advancePlayhead";

/** A transient playhead in seconds, advanced only while the preview can play. */
export function useDepthLightPlayback(length: number, playing: boolean) {
  const [playhead, setPlayhead] = useState(0);
  const clipLength = Math.max(0, length);
  const lengthRef = useRef(clipLength);

  useLayoutEffect(() => {
    lengthRef.current = clipLength;
  }, [clipLength]);

  useEffect(() => {
    setPlayhead((current) => Math.min(current, clipLength));
  }, [clipLength]);

  const advancing = playing && clipLength > 0;
  useEffect(() => {
    if (!advancing) {
      return;
    }
    let previous: number | null = null;
    let handle = 0;
    const tick = (now: number) => {
      if (previous !== null) {
        const delta = now - previous;
        setPlayhead((current) =>
          advancePlayhead(current, delta, lengthRef.current)
        );
      }
      previous = now;
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [advancing]);

  const seek = useCallback(
    (next: number) => setPlayhead(Math.min(clipLength, Math.max(0, next))),
    [clipLength]
  );

  return { time: Math.min(playhead, clipLength), seek };
}
