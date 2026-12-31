import { IMAGE_TRANSITION_SETTINGS } from "@/components/NodeUI/presets/ImageTransition/constants";
import type {
  ImageTransitionImageCoverage,
  ImageTransitionScene,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { imageTransitionFramingVelocity } from "./imageTransitionFramingVelocity";
import { imageTransitionPairKey } from "./imageTransitionPairKey";

/** One source keeps the same intrinsic fill margin in its hold and both joins. */
export function imageTransitionImageCoverage(
  scene: ImageTransitionScene,
  id: string
): ImageTransitionImageCoverage | undefined {
  const shot = scene.shots[id];
  if (
    !shot ||
    (shot.start.rotation === undefined &&
      shot.end.rotation === undefined &&
      shot.start.bend === undefined &&
      shot.end.bend === undefined &&
      shot.start.noise === undefined &&
      shot.end.noise === undefined &&
      shot.start.stretchX === undefined &&
      shot.end.stretchX === undefined &&
      shot.start.stretchY === undefined &&
      shot.end.stretchY === undefined)
  ) {
    return undefined;
  }
  const index = scene.order.indexOf(id);
  const previous =
      scene.order[index - 1] ??
      (scene.loop && index === 0 ? scene.order.at(-1) : undefined),
    next =
      scene.order[index + 1] ??
      (scene.loop && index === scene.order.length - 1
        ? scene.order[0]
        : undefined);
  const incoming = previous
    ? scene.transitions[imageTransitionPairKey(previous, id)]
    : undefined;
  const outgoing = next
    ? scene.transitions[imageTransitionPairKey(id, next)]
    : undefined;
  const incomingDuration =
    previous &&
    (incoming === undefined ||
      incoming.connection === true ||
      incoming.style === undefined ||
      incoming.style === "dive")
      ? (incoming?.duration ?? IMAGE_TRANSITION_SETTINGS.duration) *
        (1 - (incoming?.handoff ?? IMAGE_TRANSITION_SETTINGS.handoff))
      : 0;
  const outgoingDuration =
    next &&
    (outgoing === undefined ||
      outgoing.connection === true ||
      outgoing.style === undefined ||
      outgoing.style === "dive")
      ? (outgoing?.duration ?? IMAGE_TRANSITION_SETTINGS.duration) *
        (outgoing?.handoff ?? IMAGE_TRANSITION_SETTINGS.handoff)
      : 0;
  const velocity = imageTransitionFramingVelocity(shot);
  const before = -incomingDuration / 2,
    after = outgoingDuration / 2;
  const rotationMin = Math.min(
    shot.start.rotation ?? 0,
    shot.end.rotation ?? 0,
    (shot.start.rotation ?? 0) + (velocity.rotation ?? 0) * before,
    (shot.end.rotation ?? 0) + (velocity.rotation ?? 0) * after
  );
  const rotationMax = Math.max(
    shot.start.rotation ?? 0,
    shot.end.rotation ?? 0,
    (shot.start.rotation ?? 0) + (velocity.rotation ?? 0) * before,
    (shot.end.rotation ?? 0) + (velocity.rotation ?? 0) * after
  );
  const bend = Math.max(
    Math.abs(shot.start.bend ?? 0),
    Math.abs(shot.end.bend ?? 0),
    Math.abs((shot.start.bend ?? 0) + Math.tanh((velocity.bend ?? 0) * before)),
    Math.abs((shot.end.bend ?? 0) + Math.tanh((velocity.bend ?? 0) * after))
  );
  const noise = Math.max(
    Math.abs(shot.start.noise ?? 0),
    Math.abs(shot.end.noise ?? 0),
    Math.abs(
      (shot.start.noise ?? 0) + Math.tanh((velocity.noise ?? 0) * before)
    ),
    Math.abs((shot.end.noise ?? 0) + Math.tanh((velocity.noise ?? 0) * after))
  );
  const stretchMinX = Math.min(
    shot.start.stretchX ?? 1,
    shot.end.stretchX ?? 1,
    (shot.start.stretchX ?? 1) *
      Math.exp(
        Math.tanh(
          ((velocity.stretchX ?? 0) * before) / (shot.start.stretchX ?? 1)
        )
      ),
    (shot.end.stretchX ?? 1) *
      Math.exp(
        Math.tanh(((velocity.stretchX ?? 0) * after) / (shot.end.stretchX ?? 1))
      )
  );
  const stretchMinY = Math.min(
    shot.start.stretchY ?? 1,
    shot.end.stretchY ?? 1,
    (shot.start.stretchY ?? 1) *
      Math.exp(
        Math.tanh(
          ((velocity.stretchY ?? 0) * before) / (shot.start.stretchY ?? 1)
        )
      ),
    (shot.end.stretchY ?? 1) *
      Math.exp(
        Math.tanh(((velocity.stretchY ?? 0) * after) / (shot.end.stretchY ?? 1))
      )
  );
  return {
    rotationMin,
    rotationMax,
    padding: bend * 0.16 + noise * 0.05,
    stretchMinX,
    stretchMinY,
  };
}
