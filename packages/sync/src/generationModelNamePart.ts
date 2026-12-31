const DISALLOWED_RUN = /[^a-z0-9.-]+/g;
const REPEATED_HYPHENS = /-{2,}/g;
const EDGE_PUNCTUATION = /^[-.]+|[-.]+$/g;

/**
 * The model id without its first path segment (the owner), reduced to
 * `[a-z0-9.-]` for the generated file name.
 */
export function generationModelNamePart(id: string): string {
  const slash = id.indexOf("/");
  const withoutOwner = slash === -1 ? id : id.slice(slash + 1);
  const cleaned = withoutOwner
    .toLowerCase()
    .replace(DISALLOWED_RUN, "-")
    .replace(REPEATED_HYPHENS, "-")
    .replace(EDGE_PUNCTUATION, "");
  return cleaned === "" ? "model" : cleaned;
}
