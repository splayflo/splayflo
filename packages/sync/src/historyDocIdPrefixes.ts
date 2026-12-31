/** The id prefixes of a canvas's history documents: `llm:<canvasId>:`, `text:<canvasId>:` and `chat:<canvasId>:`. */
export function historyDocIdPrefixes(canvasId: string): readonly string[] {
  const encoded = encodeURIComponent(canvasId);
  return [`llm:${encoded}:`, `text:${encoded}:`, `chat:${encoded}:`];
}
