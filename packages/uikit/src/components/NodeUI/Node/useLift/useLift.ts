import type { MotionValue } from "motion/react";
import { useSpring, useTransform } from "motion/react";
import { useEffect } from "react";
import { MOTION_SPRING, useMotionReduced } from "@/motion";
import type { NodeShadowEndpoint } from "../Node.constants";
import { buildBoxShadow } from "./buildBoxShadow";
import { useNodeShadowTheme } from "./useNodeShadowTheme";

export type UseLiftOptions = {
  idle?: NodeShadowEndpoint;
  lifted?: NodeShadowEndpoint;
  spring?: { stiffness: number; damping: number };
};

/**
 * Spring the node's drop shadow between an idle (rest) and a lifted (drag) endpoint.
 * `lifted` drives a 0→1 scalar spring; the returned MotionValue is the live
 * `box-shadow` string for `NodeRoot`'s `style`. Each call owns its own spring, so
 * nodes lift independently. Under reduce motion the shadow follows `lifted`
 * at once, with no spring.
 */
export function useLift(
  lifted: boolean,
  options?: UseLiftOptions
): MotionValue<string> {
  const theme = useNodeShadowTheme();
  const idle = options?.idle ?? theme.idle;
  const raised = options?.lifted ?? theme.lifted;
  const spring = options?.spring ?? MOTION_SPRING.lift;
  const reduced = useMotionReduced();
  const target = lifted ? 1 : 0;

  const lift = useSpring(target, spring);

  useEffect(() => {
    // `jump` skips the spring, so the scalar is where the shadow says it is
    // when reduce motion turns off again.
    if (reduced) {
      lift.jump(target);
    } else {
      lift.set(target);
    }
  }, [target, reduced, lift]);

  // The spring's follower runs a frame late even with nothing to animate, so
  // under reduce motion the shadow reads the target in the same render.
  return useTransform(lift, (t) =>
    buildBoxShadow(reduced ? target : t, idle, raised)
  );
}
