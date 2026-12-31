import {
  IMAGE_TRANSITION_SETTINGS,
  IMAGE_TRANSITION_SHOT,
} from "@/components/NodeUI/presets/ImageTransition/constants";
import type {
  ImageTransitionFrame,
  ImageTransitionScene,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { coastImageTransitionFraming } from "./coastImageTransitionFraming";
import { imageTransitionImageCoverage } from "./imageTransitionImageCoverage";
import { imageTransitionPairKey } from "./imageTransitionPairKey";
import { imageTransitionTimeline } from "./imageTransitionTimeline";
import { interpolateImageTransitionFraming } from "./interpolateImageTransitionFraming";

/** One history-independent frame shared by preview and export. */
export function imageTransitionFrameAt(
  scene: ImageTransitionScene,
  time: number
): ImageTransitionFrame | null {
  const segments = imageTransitionTimeline(scene);
  const last = segments.at(-1);
  if (!last) {
    return null;
  }
  const moment = Number.isFinite(time)
    ? scene.loop
      ? Math.max(0, time) % last.end
      : Math.max(0, Math.min(last.end, time))
    : 0;
  const segment = segments.find((item) => moment < item.end) ?? last;
  const a = scene.shots[segment.from] ?? IMAGE_TRANSITION_SHOT;
  const b = scene.shots[segment.to] ?? IMAGE_TRANSITION_SHOT;
  const coverageA = imageTransitionImageCoverage(scene, segment.from);
  const coverageB =
    segment.to === segment.from
      ? coverageA
      : imageTransitionImageCoverage(scene, segment.to);
  const imageCoverage = {
    ...(scene.loop && { loopDuration: last.end }),
    ...(coverageA && { imageCoverageA: coverageA }),
    ...(coverageB && { imageCoverageB: coverageB }),
  };
  const progress = Math.max(
    0,
    Math.min(1, (moment - segment.start) / (segment.end - segment.start))
  );
  const eased =
    a.easing === "linear"
      ? progress
      : a.easing === "punch"
        ? progress < 0.5
          ? 4 * progress ** 3
          : 1 - (-2 * progress + 2) ** 3 / 2
        : progress * progress * (3 - 2 * progress);
  if (segment.kind === "image") {
    const camera = interpolateImageTransitionFraming(a.start, a.end, eased);
    return {
      from: segment.from,
      to: segment.to,
      cameraA: camera,
      cameraB: camera,
      motionA: a.motion,
      motionB: a.motion,
      directionA: a.direction,
      directionB: a.direction,
      blend: 0,
      time: moment,
      ...imageCoverage,
    };
  }
  const saved =
    scene.transitions[imageTransitionPairKey(segment.from, segment.to)];
  const settings = { ...IMAGE_TRANSITION_SETTINGS, ...saved };
  // A saved scene without the flag retains its previous family and curve.
  const connection = saved === undefined ? true : saved.connection === true;
  const phase =
    progress <= settings.handoff
      ? progress / settings.handoff / 2
      : 0.5 + (progress - settings.handoff) / (1 - settings.handoff) / 2;
  const reach = settings.impactWidth;
  const distance = Math.abs(phase - 0.5) / reach;
  const impact =
    connection && distance < 1 ? Math.sin(((1 - distance) * Math.PI) / 2) : 0;
  let samplePhase = phase;
  if (connection && settings.stutter > 0 && distance < 1) {
    // Eight short ordered holds straddle the seam without skipping the whole approach.
    const beginning = 0.5 - reach;
    const step = reach / 4;
    const held =
      beginning + Math.floor((phase - beginning) / step + 1e-10) * step;
    samplePhase = phase + (held - phase) * settings.stutter;
  }
  const effectProgress =
    settings.easing === "linear"
      ? samplePhase
      : settings.easing === "punch"
        ? samplePhase < 0.5
          ? 4 * samplePhase ** 3
          : 1 - (-2 * samplePhase + 2) ** 3 / 2
        : samplePhase * samplePhase * (3 - 2 * samplePhase);
  // With zero modifiers this is exactly the original tunnel's camera curve.
  const travel =
    settings.easing === "linear"
      ? 1 - Math.abs(samplePhase * 2 - 1)
      : Math.sin(
          Math.PI *
            (settings.easing === "smooth" ? samplePhase : effectProgress)
        ) ** 2;
  const occlusion = settings.easing === "linear" ? travel : travel ** 2;
  const zoomOcclusion = connection ? occlusion ** settings.focus : occlusion;
  const blend = Math.max(
    0,
    Math.min(1, (phase - 0.5 + settings.softness / 2) / settings.softness)
  );
  const dive = connection || settings.style === "dive";
  const incomingDepth =
    settings.depth * (connection ? settings.arrivalScale : 1);
  const sampleProgress =
    samplePhase <= 0.5
      ? samplePhase * 2 * settings.handoff
      : settings.handoff + (samplePhase - 0.5) * 2 * (1 - settings.handoff);
  const departureDuration = settings.duration * settings.handoff;
  const arrivalDuration = settings.duration * (1 - settings.handoff);
  const cameraA = dive
    ? {
        ...a.end,
        x: a.end.x + (settings.exit.x - a.end.x) * travel,
        y: a.end.y + (settings.exit.y - a.end.y) * travel,
        zoom:
          a.end.zoom *
          Math.exp(Math.log(settings.depth / a.end.zoom) * zoomOcclusion),
      }
    : a.end;
  const cameraB = dive
    ? {
        ...b.start,
        x: b.start.x + (settings.entry.x - b.start.x) * travel,
        y: b.start.y + (settings.entry.y - b.start.y) * travel,
        zoom:
          b.start.zoom *
          Math.exp(Math.log(incomingDepth / b.start.zoom) * zoomOcclusion),
      }
    : b.start;
  const outgoingVelocity =
    settings.easing === "linear"
      ? {
          x: (settings.exit.x - a.end.x) / departureDuration,
          y: (settings.exit.y - a.end.y) / departureDuration,
          zoom:
            !connection || settings.focus === 1
              ? Math.log(settings.depth / a.end.zoom) / departureDuration
              : 0,
          rotation: settings.spin / departureDuration,
        }
      : undefined;
  const incomingVelocity =
    settings.easing === "linear"
      ? {
          x: -(settings.entry.x - b.start.x) / arrivalDuration,
          y: -(settings.entry.y - b.start.y) / arrivalDuration,
          zoom:
            !connection || settings.focus === 1
              ? -Math.log(incomingDepth / b.start.zoom) / arrivalDuration
              : 0,
          rotation:
            (connection
              ? settings.spin - settings.arrivalAngle
              : -settings.spin) / arrivalDuration,
        }
      : undefined;
  return {
    from: segment.from,
    to: segment.to,
    cameraA: dive
      ? coastImageTransitionFraming(
          cameraA,
          a,
          "departure",
          samplePhase * 2,
          departureDuration,
          outgoingVelocity
        )
      : cameraA,
    cameraB: dive
      ? coastImageTransitionFraming(
          cameraB,
          b,
          "arrival",
          samplePhase * 2 - 1,
          arrivalDuration,
          incomingVelocity
        )
      : cameraB,
    motionA: a.motion * (dive ? 1 - occlusion : 1),
    motionB: b.motion * (dive ? 1 - occlusion : 1),
    directionA: a.direction,
    directionB: b.direction,
    blend: blend * blend * (3 - 2 * blend),
    time:
      connection && settings.stutter > 0
        ? segment.start + sampleProgress * (segment.end - segment.start)
        : moment,
    ...imageCoverage,
    effect: {
      style: connection ? "dive" : settings.style,
      progress: dive ? samplePhase : effectProgress,
      angle: settings.angle,
      distortion: settings.distortion,
      // Visible outgoing/incoming rotations travel in the same direction through the cut.
      spin: connection
        ? settings.spin * effectProgress * 2
        : settings.spin * travel,
      spinB: connection
        ? settings.spin * (effectProgress - 1) * 2 +
          settings.arrivalAngle * travel
        : settings.spin * travel,
      softness: settings.softness,
      exit: settings.exit,
      entry: settings.entry,
      connection,
      shear: connection ? settings.shear * travel ** 2 : 0,
      impact,
      glitch: connection ? settings.glitch * impact : 0,
      chromatic: connection ? settings.chromatic * impact : 0,
    },
  };
}
