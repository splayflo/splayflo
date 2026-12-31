import { type OperationContract, parseModelRef } from "@splayflo/models";
import { composeOperationPrompt } from "@splayflo/models/contracts/routing/composeOperationPrompt";
import type { SubmissionManifest } from "@splayflo/wire";
import type { ImagePart, TextPart } from "ai";
import type { TextRequest } from "@/core/llm/types";
import { encodeConversationMessages } from "./encodeConversationMessages";
import { isAnthropicEffort } from "./isAnthropicEffort";
import { isOpenAiEffort } from "./isOpenAiEffort";
import { joinConversationTurns } from "./joinConversationTurns";
import type { CheckedImage, EncodedOperation } from "./types";

export function encodeTextOperation(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedOperation {
  const ref = parseModelRef(contract.modelRef);
  if (
    !ref ||
    ref.host === "fal" ||
    contract.binding.codec !== "ai-sdk-messages" ||
    contract.binding.conversions.length > 0 ||
    contract.output.decoder.id !== "sdk-text" ||
    contract.routePolicy.kind === "exact-endpoint"
  ) {
    throw new Error("Text binding cannot express this contract");
  }
  const route: NonNullable<TextRequest["contractRoute"]> = {
    host: ref.host,
    policy: contract.routePolicy,
    acceptsImages: contract.inputs.messageImages !== undefined,
  };
  const request: TextRequest = { model: ref.modelId, contractRoute: route };
  const context = manifest.inputs.filter(
    (input) => input.kind === "text" && input.role === "context"
  );
  if (context.length > 1) {
    throw new Error("Context must have one source");
  }
  const contextText = context
    .flatMap((input) => (input.kind === "text" ? [input.text] : []))
    .join("");
  if (contract.textPolicy.kind === "messages" && manifest.conversation) {
    if (contextText.trim() && contract.textPolicy.context === "reject") {
      throw new Error("Context is unsupported");
    }
    const caching = contract.textPolicy.conversation?.caching;
    if (!caching) {
      throw new Error("This model does not hold a conversation");
    }
    const images = new Map<string, CheckedImage>();
    for (const input of manifest.inputs) {
      const image =
        input.kind === "image" ? files.get(input.fileIndex) : undefined;
      if (image) {
        images.set(input.inputKey, image);
      }
    }
    request.messages = encodeConversationMessages({
      turns: joinConversationTurns(manifest.conversation.turns),
      images,
      system: contextText,
      caching,
      host: ref.host,
    });
    route.conversation = { sessionId: manifest.conversation.sessionId };
  } else if (contract.textPolicy.kind === "messages") {
    if (contextText.trim() && contract.textPolicy.context === "reject") {
      throw new Error("Context is unsupported");
    }
    const content: (TextPart | ImagePart)[] = [];
    const orderedInputs = [
      ...manifest.inputs.filter(
        (input) => input.kind === "text" && input.origin === "user"
      ),
      ...manifest.inputs.filter(
        (input) => input.kind !== "text" || input.origin !== "user"
      ),
    ];
    for (const input of orderedInputs) {
      if (input.kind === "text") {
        if (input.role !== "context" && input.text.trim()) {
          content.push({ type: "text", text: input.text });
        }
      } else if (
        input.kind === "image" &&
        input.role === "messageImages" &&
        contract.inputs.messageImages
      ) {
        const image = files.get(input.fileIndex);
        if (!image) {
          throw new Error("Assigned image is missing");
        }
        content.push({
          type: "image",
          image: image.dataUrl,
          mediaType: image.mime,
        });
      } else {
        throw new Error("Input is not supported by this text binding");
      }
    }
    if (!content.length) {
      throw new Error("A user task is required");
    }
    request.messages = [{ role: "user", content }];
    if (contextText.trim()) {
      request.system = contextText;
    }
  } else if (contract.textPolicy.kind === "prompt") {
    if (contextText.trim() && contract.textPolicy.context === "reject") {
      throw new Error("Context is unsupported");
    }
    const groups = new Map<string, { label: string; texts: string[] }>();
    const user: string[] = [];
    for (const input of manifest.inputs) {
      if (input.kind !== "text") {
        throw new Error("Prompt binding takes only text");
      }
      if (input.origin === "user") {
        user.push(input.text);
      } else if (input.origin === "input" && input.group) {
        const group = groups.get(input.group.key) ?? {
          label: input.group.label,
          texts: [],
        };
        group.texts.push(input.text);
        groups.set(input.group.key, group);
      }
    }
    const prompt = composeOperationPrompt({
      context: contextText,
      user: user.join("\n"),
      groups: [...groups.values()],
    });
    if (prompt || contract.textPolicy.blank === "empty-string") {
      request.prompt = prompt;
    }
  } else {
    throw new Error("Text policy is unsupported");
  }
  for (const setting of manifest.settings) {
    const field = contract.binding.settingFields[setting.key];
    if (field === "effort") {
      if (ref.host === "anthropic" && isAnthropicEffort(setting.value)) {
        route.effort = setting.value;
        continue;
      }
      if (
        (ref.host === "vercel" || ref.host === "openrouter") &&
        ref.modelId.startsWith("openai/") &&
        isOpenAiEffort(setting.value)
      ) {
        route.openaiEffort = setting.value;
        continue;
      }
      throw new Error("Text setting has no reviewed SDK destination");
    }
    if (typeof setting.value !== "number") {
      throw new Error("Text settings must be numeric");
    }
    switch (field) {
      case "maxOutputTokens":
        request.maxOutputTokens = setting.value;
        break;
      case "temperature":
        request.temperature = setting.value;
        break;
      case "topP":
        request.topP = setting.value;
        break;
      case "frequencyPenalty":
        request.frequencyPenalty = setting.value;
        break;
      case "presencePenalty":
        request.presencePenalty = setting.value;
        break;
      case "seed":
        request.seed = setting.value;
        break;
      default:
        throw new Error("Text setting has no reviewed SDK destination");
    }
  }
  return { kind: "sdk-text", request };
}
