import {
  DEFAULT_MODEL_LOOK,
  MODEL_LIGHT_CHOICES,
  MODEL_SHADING_CHOICES,
} from "./constants";
import type { ModelLook } from "./types";

/**
 * Reads a light and shading, and Clay's two details, out of anything: a field
 * missing or unknown (an older node, another build's choice) takes the
 * default's.
 */
export function readModelLook(look: unknown): ModelLook {
  const record =
    typeof look === "object" && look !== null && !Array.isArray(look)
      ? look
      : {};
  const light = Reflect.get(record, "light");
  const shading = Reflect.get(record, "shading");
  const cavity = Reflect.get(record, "cavity");
  const occlusion = Reflect.get(record, "occlusion");
  return {
    light:
      MODEL_LIGHT_CHOICES.find((choice) => choice.value === light)?.value ??
      DEFAULT_MODEL_LOOK.light,
    shading:
      MODEL_SHADING_CHOICES.find((choice) => choice.value === shading)?.value ??
      DEFAULT_MODEL_LOOK.shading,
    cavity: typeof cavity === "boolean" ? cavity : DEFAULT_MODEL_LOOK.cavity,
    occlusion:
      typeof occlusion === "boolean" ? occlusion : DEFAULT_MODEL_LOOK.occlusion,
  };
}
