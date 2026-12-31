import type { ConversationTurn } from "@splayflo/wire";

/**
 * The text of the message being sent: the text parts of the user turns after
 * the last reply, which the encoder joins into one message.
 */
export function lastUserText(turns: readonly ConversationTurn[]): string {
  const texts: string[] = [];
  for (const turn of turns) {
    if (turn.role === "assistant") {
      if (turn.text.trim()) {
        texts.length = 0;
      }
      continue;
    }
    for (const part of turn.parts) {
      if (part.kind === "text") {
        texts.push(part.text);
      }
    }
  }
  return texts.join("\n");
}
