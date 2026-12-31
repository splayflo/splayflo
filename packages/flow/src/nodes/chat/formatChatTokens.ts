/** A token count as the chat meter shows it: "950", "4.2k", "48k". */
export function formatChatTokens(tokens: number): string {
  if (tokens < 1000) {
    return String(tokens);
  }
  const thousands = Math.round(tokens / 100) / 10;
  return thousands < 10 ? `${thousands}k` : `${Math.round(thousands)}k`;
}
