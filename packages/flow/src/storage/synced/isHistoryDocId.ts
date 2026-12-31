import {
  type HistoryDocKind,
  isHistoryDocKind,
  type ParsedDocId,
} from "@splayflo/sync";

/**
 * Whether a parsed document id names a history document (`llm:`, `text:` or
 * `chat:`): `isHistoryDocKind` over its kind, narrowing the id to the variant
 * that carries the canvas and the node.
 */
export function isHistoryDocId(
  parsed: ParsedDocId | null
): parsed is Extract<ParsedDocId, { kind: HistoryDocKind }> {
  return parsed !== null && isHistoryDocKind(parsed.kind);
}
