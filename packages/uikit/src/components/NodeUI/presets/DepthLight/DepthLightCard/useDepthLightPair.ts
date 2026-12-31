import { useEffect, useState } from "react";
import {
  type DepthLightPair,
  loadDepthLightPair,
} from "@/components/NodeUI/presets/DepthLight/utils/loadDepthLightPair";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";

type PairState = {
  phase: "idle" | "loading" | "ready" | "failed";
  pair: DepthLightPair | null;
  message: string | null;
};

const IDLE = { phase: "idle", pair: null, message: null } satisfies PairState;

/** Loads and decodes the wired pair for the stage; a new source aborts the old load and takes none of its result. */
export function useDepthLightPair(
  pictureSrc: string | null,
  depthSrc: string | null,
  convention: DepthConvention
): PairState {
  const [state, setState] = useState<PairState>(IDLE);
  useEffect(() => {
    if (!(pictureSrc && depthSrc)) {
      setState(IDLE);
      return;
    }
    const controller = new AbortController();
    setState({ phase: "loading", pair: null, message: null });
    loadDepthLightPair(pictureSrc, depthSrc, convention, controller.signal)
      .then((pair) => {
        if (!controller.signal.aborted) {
          setState({ phase: "ready", pair, message: null });
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            phase: "failed",
            pair: null,
            message: reason instanceof Error ? reason.message : String(reason),
          });
        }
      });
    return () => controller.abort();
  }, [pictureSrc, depthSrc, convention]);
  return state;
}
