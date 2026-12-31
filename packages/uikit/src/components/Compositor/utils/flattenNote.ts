export function flattenNote(note: string): string {
  return note.replace(/\s+/g, " ").trim();
}
