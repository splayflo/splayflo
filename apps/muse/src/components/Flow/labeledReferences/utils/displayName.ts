/** A node name as the prompt names it: `-` and `_` as spaces, spaces collapsed, case kept. */
export function displayName(name: string): string {
  return name.replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
}
