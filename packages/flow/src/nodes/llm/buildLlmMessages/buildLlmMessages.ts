import { toMediaRef } from "@/assets/toMediaRef";
import { appendNoPreamble } from "@/nodes/llm/appendNoPreamble";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import type {
  LlmMessagePart,
  LlmRequestBody,
  LlmResolvedInput,
  LlmTextSettings,
} from "@/nodes/llm/types";

type BuildLlmMessagesArgs = {
  model: string;
  system: string;
  userPrompt: string;
  inputs: readonly LlmResolvedInput[];
  loadAsset: (assetId: string) => Promise<Blob | undefined>;
  settings?: LlmTextSettings;
};

async function toPart(
  input: LlmResolvedInput,
  loadAsset: BuildLlmMessagesArgs["loadAsset"]
): Promise<LlmMessagePart | null> {
  if (input.payload === undefined) {
    return null;
  }

  if (input.datatype === "image") {
    const ref = toMediaRef(input.payload);
    if (!ref) {
      return null;
    }
    const blob = await loadAsset(ref.assetId);
    if (!blob) {
      throw new Error(`Image asset missing for ${input.sourceLabel}`);
    }
    return { type: "image", image: blob };
  }

  if (input.datatype === "json") {
    return {
      type: "text",
      text: `\`\`\`json\n${JSON.stringify(input.payload)}\n\`\`\``,
    };
  }

  if (
    input.payload === "" ||
    input.payload === null ||
    input.payload === undefined
  ) {
    return null;
  }
  return { type: "text", text: String(input.payload) };
}

export async function buildLlmMessages(
  args: BuildLlmMessagesArgs
): Promise<LlmRequestBody> {
  const parts: LlmMessagePart[] = [];
  if (args.userPrompt !== "") {
    parts.push({ type: "text", text: args.userPrompt });
  }
  let labelledIndex: number | null = null;
  for (const input of args.inputs) {
    if (input.inputIndex !== labelledIndex) {
      parts.push({
        type: "text",
        text: formatInputLabel(input.inputIndex, input.sourceLabel),
      });
      labelledIndex = input.inputIndex;
    }
    const part = await toPart(input, args.loadAsset);
    if (part) {
      parts.push(part);
    }
  }
  return {
    model: args.model,
    system: appendNoPreamble(args.system),
    messages: [{ role: "user", content: parts }],
    ...(args.settings?.temperature === undefined
      ? {}
      : { temperature: args.settings.temperature }),
    ...(args.settings?.topP === undefined ? {} : { topP: args.settings.topP }),
    ...(args.settings?.frequencyPenalty === undefined
      ? {}
      : { frequencyPenalty: args.settings.frequencyPenalty }),
    ...(args.settings?.presencePenalty === undefined
      ? {}
      : { presencePenalty: args.settings.presencePenalty }),
  };
}
