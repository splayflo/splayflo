/**
 * The import origin's `sourceRevisionKey` for one revision of a prompt
 * block. It names the message, not the revision number: two devices sending
 * at once can renumber messages, and a shifted number would defeat the
 * import dedupe (spec row 35).
 */
export function promptRevisionKey(blockId: string, messageId: string): string {
  return `${blockId}:${messageId}`;
}
