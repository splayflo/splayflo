/** Byte counts describe the final encoded file, before provider base64 transport. */
export function imageInputSizeError(
  bytes: number,
  limit: number,
  scope: "application" | "provider" | "host",
  label = "Input image"
): string {
  const actualMiB = Math.ceil((bytes / (1024 * 1024)) * 10) / 10;
  const limitMiB = Math.floor((limit / (1024 * 1024)) * 10) / 10;
  const action =
    scope === "application"
      ? "Use a smaller image."
      : "Use a smaller image or choose a model with a higher limit.";
  return `${label} is ${actualMiB} MiB (${bytes.toLocaleString("en-US")} bytes); the ${scope} limit is ${limitMiB} MiB (${limit.toLocaleString("en-US")} bytes). ${action}`;
}
