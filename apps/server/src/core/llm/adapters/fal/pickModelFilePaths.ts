import type { ModelFileDecoder } from "@splayflo/models";

/**
 * The file list a model decoder reads for a job: the override's paths when the
 * job's settings hold the override's value, else `paths`. A job with no stored
 * settings reads `paths`.
 */
export function pickModelFilePaths(
  decoder: ModelFileDecoder,
  settings: Readonly<Record<string, unknown>> | undefined
): readonly string[] {
  const override = decoder.override;
  if (
    override !== undefined &&
    settings?.[override.setting] === override.equals
  ) {
    return override.paths;
  }
  return decoder.paths;
}
