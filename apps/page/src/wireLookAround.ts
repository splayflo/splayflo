import type { DepthScene } from "@splayflo/depth-scene";
import { fadeIn } from "./fadeIn";
import { fadeOut } from "./fadeOut";

/** Starts tilt inside the initial tap, then keeps a quick recenter within reach. */
export function wireLookAround(
  look: HTMLElement,
  recenter: HTMLElement,
  scene: DepthScene,
  reducedMotion: boolean,
  signal?: AbortSignal
): void {
  if (reducedMotion || scene.flat) {
    return;
  }
  fadeIn(look, reducedMotion);
  look.addEventListener(
    "click",
    () => {
      // Both inside the tap: the motion and fullscreen requests need it.
      scene.begin().then((answer) => {
        if (answer.motion === "granted" && !(scene.flat || signal?.aborted)) {
          fadeIn(recenter, reducedMotion);
        }
      });
      fadeOut(look, reducedMotion, signal);
    },
    { once: true, signal }
  );
  recenter.addEventListener("click", () => scene.recenter(), { signal });
}
