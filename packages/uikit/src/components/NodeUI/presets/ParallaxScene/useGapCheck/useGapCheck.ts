import { useEffect, useState } from "react";
import {
  GAP_CHECK_DELAY_MS,
  GAP_CHECK_LONG_SIDE_PX,
  GAP_CHECK_SLICE_MS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ClipGap,
  ParallaxSize,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type {
  GapContext,
  SceneTiming,
} from "@/components/NodeUI/presets/ParallaxScene/render/findSceneGaps";
import { scanSceneGaps } from "@/components/NodeUI/presets/ParallaxScene/render/scanSceneGaps";
import { fitLongSide } from "@/components/NodeUI/presets/ParallaxScene/utils/fitLongSide";

function createOffscreenContext(size: ParallaxSize): GapContext | null {
  if (typeof OffscreenCanvas === "undefined") {
    return null;
  }
  // Every sample is read back: a canvas made for reading is faster at it.
  return new OffscreenCanvas(size.width, size.height).getContext("2d", {
    willReadFrequently: true,
  });
}

/**
 * Checks the whole move for empty areas a moment after the scene stops
 * changing, so a drag is checked once when it ends. The samples are drawn a
 * few milliseconds at a time, so the check never holds up a frame.
 */
export function useGapCheck(
  frame: SceneFrame | null,
  timing: SceneTiming,
  createContext: (
    size: ParallaxSize
  ) => GapContext | null = createOffscreenContext
): ClipGap | null {
  const [gap, setGap] = useState<ClipGap | null>(null);
  const { duration, easing, ramp, loop } = timing;

  useEffect(() => {
    if (frame === null) {
      setGap(null);
      return;
    }
    let timer = setTimeout(() => {
      const size = fitLongSide(frame.view.output, GAP_CHECK_LONG_SIDE_PX);
      const context = createContext(size);
      if (!context) {
        setGap(null);
        return;
      }
      const scan = scanSceneGaps({
        frame,
        timing: { duration, easing, ramp, loop },
        size,
        context,
      });
      const slice = () => {
        const until = performance.now() + GAP_CHECK_SLICE_MS;
        let step = scan.next();
        while (!step.done && performance.now() < until) {
          step = scan.next();
        }
        if (step.done) {
          setGap(step.value);
        } else {
          timer = setTimeout(slice, 0);
        }
      };
      slice();
    }, GAP_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [frame, duration, easing, ramp, loop, createContext]);

  return gap;
}
