import { MESHY_T25_MAX_PROMPT } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { ResolvedSetting } from "@splayflo/models/contracts/types";

/** Validate the shape before blank text or provider defaults are normalized. */
export function checkMeshyT25Request(
  settings: readonly ResolvedSetting[],
  text: readonly { origin: string; role: string; text: string }[]
): { ok: true; prompt: string } | { ok: false; error: string } {
  const values = new Map(settings.map(({ key, value }) => [key, value]));
  if (
    text.length > 1 ||
    text.some(({ origin, role }) => origin !== "user" || role !== "prompt")
  ) {
    return { ok: false, error: "Meshy accepts one authored texture prompt." };
  }
  if (
    values.get("shouldTexture") === false &&
    (text.length || values.has("textureModel"))
  ) {
    return {
      ok: false,
      error: "Turn on textures to use a texture model or prompt.",
    };
  }
  if (values.get("textureModel") === "meshy-n1" && text.length > 0) {
    return { ok: false, error: "Meshy N1 uses Picture as its texture guide." };
  }
  const prompt = text[0]?.text.trim() ?? "";
  if (Array.from(prompt).length > MESHY_T25_MAX_PROMPT) {
    return {
      ok: false,
      error: "Texture prompt must be 800 characters or fewer.",
    };
  }
  return { ok: true, prompt };
}
