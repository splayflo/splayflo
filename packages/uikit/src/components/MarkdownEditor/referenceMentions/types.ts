/** Authored on a prompt chip. A wire keeps its identity when its source is renamed. */
export type PromptReferenceMention = {
  edgeId: string;
  kind: "image" | "video";
  name: string;
  sourceId: string;
  sourceHandle: string | null;
};

/** A live, connected reference the prompt editor can offer. */
export type PromptReferenceOption = PromptReferenceMention & {
  thumbnail?: string;
};
