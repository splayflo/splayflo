import type { ConversationPart, ConversationTurn } from "@splayflo/wire";

export type JoinedTurn =
  | { role: "user"; parts: ConversationPart[] }
  | { role: "assistant"; text: string };

/**
 * The turns as a model takes them: a reply with no text (stopped before it
 * wrote any) is dropped, and so is a blank text part, which Claude refuses,
 * with any user turn it leaves empty; user turns left side by side (by that,
 * or by a reply that failed) are joined into one, their parts in order.
 */
export function joinConversationTurns(
  turns: readonly ConversationTurn[]
): JoinedTurn[] {
  const joined: JoinedTurn[] = [];
  for (const turn of turns) {
    if (turn.role === "assistant") {
      if (turn.text.trim()) {
        joined.push({ role: "assistant", text: turn.text });
      }
      continue;
    }
    const parts = turn.parts.filter(
      (part) => part.kind !== "text" || part.text.trim()
    );
    if (parts.length === 0) {
      continue;
    }
    const last = joined.at(-1);
    if (last?.role === "user") {
      last.parts.push(...parts);
    } else {
      joined.push({ role: "user", parts });
    }
  }
  return joined;
}
