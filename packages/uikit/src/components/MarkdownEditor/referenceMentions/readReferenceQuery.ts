import type { EditorState } from "@tiptap/pm/state";

const MENTION_END = /(?:^|[\s(])@([\p{L}\p{M}\p{N}_-]*)$/u;

/** A typed query ends at the caret; a completed atom takes one position. */
export function readReferenceQuery(
  state: EditorState
): { from: number; to: number; query: string } | undefined {
  const { empty, $from } = state.selection;
  if (
    !(empty && $from.parent.isTextblock) ||
    $from.parent.type.spec.code ||
    $from.marks().some((mark) => mark.type.spec.code)
  ) {
    return;
  }
  const before = $from.parent.textBetween(
    0,
    $from.parentOffset,
    undefined,
    "\uFFFC"
  );
  const query = MENTION_END.exec(before)?.[1];
  if (query === undefined) {
    return;
  }
  return { from: $from.pos - query.length - 1, to: $from.pos, query };
}
