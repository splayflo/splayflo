export function composeOperationPrompt(args: {
  context: string;
  user: string;
  groups: readonly { label: string; texts: readonly string[] }[];
}): string {
  const blocks = [args.context.trim(), args.user.trim()];
  for (const group of args.groups) {
    const texts = group.texts
      .map((text) => text.trim())
      .filter((text) => text !== "");
    if (texts.length > 0) {
      blocks.push(`${group.label}\n${texts.join("\n")}`);
    }
  }
  return blocks.filter((block) => block !== "").join("\n\n");
}
