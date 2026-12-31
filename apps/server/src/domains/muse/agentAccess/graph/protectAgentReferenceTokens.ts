import { PROMPT_REFERENCE_PATTERN } from "./promptTree";

/** Preserve escaped literals and keep reference delimiters out of CommonMark. */
export function protectAgentReferenceTokens(markdown: string) {
  let prefix = "\ue000";
  while (markdown.includes(prefix)) {
    prefix += "\ue000";
  }
  const suffix = "\ue001";
  const tokens = new Map<string, { raw: string; payload: string }>();
  const text = markdown.replace(
    PROMPT_REFERENCE_PATTERN,
    (raw: string, payload: string, index: number) => {
      let start = index;
      while (start > 0 && markdown[start - 1] === "\\") {
        start -= 1;
      }
      if ((index - start) % 2 !== 0) {
        return raw;
      }
      const marker = `${prefix}${tokens.size}${suffix}`;
      tokens.set(marker, { raw, payload });
      return marker;
    }
  );
  const pattern = new RegExp(`${prefix}[0-9]+${suffix}`, "gu");
  return {
    text,
    find: (value: string) => value.matchAll(pattern),
    token: (marker: string) => tokens.get(marker),
    literal: (value: string) =>
      value.replace(pattern, (marker) => tokens.get(marker)?.raw ?? marker),
  };
}
