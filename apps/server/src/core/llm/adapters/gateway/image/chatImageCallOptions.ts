import type { ModelCapabilities } from "@splayflo/models";
import type { ModelMessage, UserContent } from "ai";
import { mapChatImageSettings } from "@/core/llm/adapters/gateway/mapChatImageSettings";
import type { GatewayProviderOptions } from "@/core/llm/adapters/gateway/mapImageSettings";
import type { ImageRequest } from "@/core/llm/types";
import { filePartFromDataUrl } from "./filePartFromDataUrl";

export type ChatImageCallOptions = {
  messages: ModelMessage[];
  providerOptions?: GatewayProviderOptions;
};

/**
 * Everything a chat-path image call sends except the model and the call
 * settings. Throws before any request when an input image is not a data URL.
 */
export function chatImageCallOptions(
  req: ImageRequest,
  capabilities: ModelCapabilities
): ChatImageCallOptions {
  const content: UserContent = [
    { type: "text", text: req.prompt },
    ...(req.images ?? []).map(filePartFromDataUrl),
  ];
  const providerOptions = mapChatImageSettings(req, capabilities);
  return {
    messages: [{ role: "user", content }],
    ...(providerOptions === undefined ? {} : { providerOptions }),
  };
}
