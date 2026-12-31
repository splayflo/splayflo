/**
 * The text drawn on a reference's label: the node name with `-` and `_`
 * as spaces, runs of spaces collapsed, trimmed, in capitals.
 */
export function labelText(name: string): string {
  return name.replace(/[-_]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}
