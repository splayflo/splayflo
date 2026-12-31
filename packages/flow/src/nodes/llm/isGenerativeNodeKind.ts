export const GENERATIVE_NODE_KINDS = [
  "llmText",
  "llmImage",
  "llmVideo",
  "llmAudio",
] as const;
export type GenerativeNodeKind = (typeof GENERATIVE_NODE_KINDS)[number];

export function isGenerativeNodeKind(
  kind: string | undefined
): kind is GenerativeNodeKind {
  return (
    kind === "llmText" ||
    kind === "llmImage" ||
    kind === "llmVideo" ||
    kind === "llmAudio"
  );
}
