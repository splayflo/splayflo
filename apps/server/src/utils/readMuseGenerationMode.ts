import type { GenerationCapability } from "@splayflo/wire";

/** An explicit bridge override keeps the stored protocol floor on rollback. */
export function readMuseGenerationMode(
  env: Record<string, string | undefined>
): GenerationCapability["mode"] {
  const mode = env.MUSE_GENERATION_MODE;
  if (mode === "server" || mode === "bridge") {
    return mode;
  }
  if (mode !== undefined && mode !== "") {
    throw new Error("MUSE_GENERATION_MODE must be server or bridge");
  }
  return env.NODE_ENV === "production" && env.MUSE_WORLD === "production"
    ? "server"
    : "bridge";
}
