/**
 * The raw `ALLOWED_ORIGINS`: comma-separated, each entry trimmed, empty ones
 * dropped; unset or blank is `undefined`. The only reader of the variable,
 * and it adds no default: production allows exactly what is named here.
 */
export function readAllowedOrigins(
  env: Record<string, string | undefined>
): string[] | undefined {
  const entries = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  return entries.length === 0 ? undefined : entries;
}
