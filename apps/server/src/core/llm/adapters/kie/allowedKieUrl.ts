/** An exact CDN origin check, including every result redirect's destination. */
export function allowedKieUrl(
  value: unknown,
  origin: string,
  base?: URL
): URL | undefined {
  if (typeof value !== "string" || value.trim() === "") {
    return undefined;
  }
  try {
    const url = new URL(value, base);
    if (
      url.protocol === "https:" &&
      url.origin === origin &&
      url.username === "" &&
      url.password === ""
    ) {
      return url;
    }
  } catch {
    // Invalid provider-supplied URL.
  }
  return undefined;
}

export function approvedKieResultUrl(
  value: unknown,
  origins: readonly string[],
  base?: URL
): URL | undefined {
  for (const origin of origins) {
    const url = allowedKieUrl(value, origin, base);
    if (url) {
      return url;
    }
  }
}
