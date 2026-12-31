import { useCallback, useLayoutEffect, useState } from "react";
import type { StageSize } from "@/components/NodeUI/presets/StageFrame/types";

type UseSlotSizeResult = {
  ref: (element: HTMLElement | null) => void;
  size: StageSize;
};

/**
 * The layout size of the element the stage is fitted into.
 *
 * Measured in a layout effect, so the first frame already has its size and a
 * new stage never paints at zero and then jumps. A resize observer follows the
 * slot after that: a resized node or a wider card.
 *
 * Layout pixels, never `getBoundingClientRect`: React Flow zooms the canvas
 * with a transform, so the on-screen box is the layout box times the zoom.
 * Fitting the frame to that shrank it with the zoom and left empty stage
 * around the image at every zoom below 100%.
 */
export function useSlotSize(): UseSlotSizeResult {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<StageSize>({ width: 0, height: 0 });
  const ref = useCallback((node: HTMLElement | null) => setElement(node), []);

  useLayoutEffect(() => {
    if (!element) {
      return;
    }
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height }
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref, size };
}
