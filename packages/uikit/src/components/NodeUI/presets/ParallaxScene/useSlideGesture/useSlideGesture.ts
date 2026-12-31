import { useCallback, useRef } from "react";

/** One slide, one undo step: the same gesture id from the first change until the slide ends. */
export function useSlideGesture(onGestureEnd: () => void): {
  gesture: (kind: string) => string;
  end: () => void;
} {
  const current = useRef<string | null>(null);
  const count = useRef(0);
  const gesture = useCallback((kind: string) => {
    if (current.current === null) {
      count.current += 1;
      current.current = `${kind}:${count.current}`;
    }
    return current.current;
  }, []);
  const end = useCallback(() => {
    if (current.current !== null) {
      current.current = null;
      onGestureEnd();
    }
  }, [onGestureEnd]);
  return { gesture, end };
}
