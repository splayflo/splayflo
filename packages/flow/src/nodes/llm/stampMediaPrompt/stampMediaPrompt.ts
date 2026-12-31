import { composeMediaPrompt } from "@/nodes/llm/composeMediaPrompt";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import { payloadToString } from "@/nodes/llm/payloadToString/payloadToString";
import type { LlmResolvedInput } from "@/nodes/llm/types";

type StampMediaPromptArgs = {
  system: string;
  user: string;
  /** Live wires in rank order — the same order the roster shows. */
  inputs: readonly LlmResolvedInput[];
};

/**
 * The image/video path has no multipart message to hang labels on: the model
 * gets one prompt string plus attached files. So the numbering lives in the
 * prompt, one block per wire, in the same order `boundImageSources` slices the
 * image bytes. Image payloads are never inlined — they travel as sources.
 *
 * A wire that contributes no text contributes no block. A lone
 * `Input 3 — Robot Front and Back` is not a caption the model can attach to
 * anything: it reads as subject matter, and it lands last, where an image
 * model weighs it most — turning a restyle request into a fresh drawing of
 * whatever the wires happened to be named.
 */
export function stampMediaPrompt(args: StampMediaPromptArgs): string {
  const blocks: string[] = [args.system, args.user];
  const groups = new Map<string, { label: string; texts: string[] }>();
  for (const input of args.inputs) {
    let group = groups.get(input.edgeId);
    if (!group) {
      group = {
        label: formatInputLabel(input.inputIndex, input.sourceLabel),
        texts: [],
      };
      groups.set(input.edgeId, group);
    }
    if (input.datatype !== "image") {
      const text = payloadToString(input.payload).trim();
      if (text !== "") {
        group.texts.push(text);
      }
    }
  }
  for (const group of groups.values()) {
    if (group.texts.length === 0) {
      continue;
    }
    blocks.push(`${group.label}\n${group.texts.join("\n")}`);
  }
  return composeMediaPrompt(blocks);
}
