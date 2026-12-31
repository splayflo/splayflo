export function paletteToMarkdown(swatches: readonly string[]): string {
  return swatches.map((hex) => `- \`${hex}\``).join("\n");
}
