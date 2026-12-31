import type { ModelMessage } from "ai";

const DATA_URL = /^data:[^;,]*;base64,(.*)$/s;

/**
 * The prompt the completion log stores: the messages as JSON, with the bytes
 * of every attached image replaced by their size, next to the part's media
 * type. The log keeps where each image sat among the text and what it was,
 * not megabytes of it per row; the image itself stays in the browser's store.
 */
export function describeMessagesForLog(
  messages: readonly ModelMessage[]
): string {
  return JSON.stringify(messages, (key, value: unknown) => {
    if (value instanceof Uint8Array) {
      return `<${value.byteLength} bytes>`;
    }
    // Contract encoding carries an image as a base64 data URL.
    if (key === "image" && typeof value === "string") {
      const match = DATA_URL.exec(value);
      if (match?.[1] !== undefined) {
        return `<${Buffer.from(match[1], "base64").byteLength} bytes>`;
      }
    }
    return value;
  });
}
