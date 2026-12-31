import { resolveOperation } from "@splayflo/models/contracts/routing/resolveOperation";
import type { SubmissionManifest } from "@splayflo/wire";
import { checkUpscaleSettings } from "./checkUpscaleSettings";
import { DEFAULT_UPSCALE_MODEL } from "./constants";
import { effectiveUpscaleSettings } from "./effectiveUpscaleSettings";
import type { UpscaleOperation } from "./findUpscaleOperation";
import type { VideoMediaRef, VideoUpscaleSettings } from "./types";
import { upscaleSubmissionSettings } from "./upscaleSubmissionSettings";

/** The settings shown and sent, checked against the source currently on the wire. */
export function planUpscaleRender(
  upscale: UpscaleOperation,
  choices: VideoUpscaleSettings,
  source: VideoMediaRef | null
) {
  const domains = upscale.operation.settings;
  if (upscale.operation.modelRef === DEFAULT_UPSCALE_MODEL) {
    const effective = effectiveUpscaleSettings(choices, domains);
    return {
      effective,
      resolution: effective.targetResolution,
      settings: upscaleSubmissionSettings(effective),
      issue: checkUpscaleSettings(effective, source, domains),
    };
  }
  const fallback = domains.targetResolution?.default;
  const resolution =
    choices.geminiResolution ??
    (fallback?.kind === "value" && typeof fallback.value === "string"
      ? fallback.value
      : "");
  const settings = [
    { key: "targetResolution", value: resolution, origin: "explicit" },
  ] satisfies SubmissionManifest["settings"];
  if (!source) {
    return { effective: null, resolution, settings, issue: null };
  }
  const videoFacts = {
    mime: source.mime,
    bytes: source.size,
    durationMs: source.durationMs,
    width: source.width,
    height: source.height,
  };
  const plan = resolveOperation(
    {
      lookupApprovedModel: (ref) =>
        ref === upscale.projection.modelRef ? upscale.projection : undefined,
    },
    {
      modelRef: upscale.operation.modelRef,
      outputModality: "video",
      user: "",
      context: "",
      settings,
      connections: [
        {
          inputKey: "source",
          datatype: "video",
          shape: "scalar",
          intent: { kind: "automatic" },
          materialization: "resolved",
          values: [{ valueKey: "source:0", datatype: "video", videoFacts }],
        },
      ],
    }
  );
  return {
    effective: null,
    resolution,
    settings,
    issue:
      plan.state === "ready"
        ? null
        : (plan.issues[0]?.message ?? "The source video is unavailable."),
  };
}
