import type { ModelMessage } from "ai";

/**
 * Hands each `data:` URL image to the SDK as its base64 payload. The AI SDK
 * reads an image string that parses as a URL as a link to fetch unless the
 * provider accepts that URL, and the Claude provider accepts only `http(s)`
 * image URLs, so a data URL stopped every image request before it left
 * ("URL scheme must be http or https, got data:"). The other hosts accept any
 * URL and are not touched.
 */
export function inlineDataUrlImages(messages: ModelMessage[]): ModelMessage[] {
  return messages.map((message) => {
    if (message.role !== "user" || typeof message.content === "string") {
      return message;
    }
    return {
      ...message,
      content: message.content.map((part) => {
        if (part.type !== "image" || typeof part.image !== "string") {
          return part;
        }
        const match = /^data:([^;,]+);base64,(.*)$/s.exec(part.image);
        if (!match) {
          return part;
        }
        return {
          ...part,
          image: match[2] ?? "",
          mediaType: part.mediaType ?? match[1],
        };
      }),
    };
  });
}
