import { describe, expect, test } from "bun:test";
import { buildNamePrompt } from "./buildNamePrompt";
import { NAME_INPUT_MAX_CHARS } from "./constants";

describe("buildNamePrompt", () => {
  test("truncates the sample to the input cap", () => {
    const { messages } = buildNamePrompt({
      kind: "Text Editor",
      text: "x".repeat(NAME_INPUT_MAX_CHARS + 500),
    });
    const serialized = JSON.stringify(messages);
    expect(serialized).not.toContain("x".repeat(NAME_INPUT_MAX_CHARS + 1));
  });

  test("lists used names so the model can differ from them", () => {
    const { messages } = buildNamePrompt({
      kind: "Text Editor",
      text: "rain",
      usedNames: ["Neon Alley"],
    });
    expect(JSON.stringify(messages)).toContain("Neon Alley");
  });

  test("only the image branch forbids transcribing on-screen text", () => {
    const image = buildNamePrompt({
      kind: "Image",
      imageDataUrl: "data:image/webp;base64,AAA",
    });
    const text = buildNamePrompt({ kind: "Text Editor", text: "rain" });
    const systemOf = (built: ReturnType<typeof buildNamePrompt>) =>
      built.messages.find((message) => message.role === "system")?.content;
    expect(String(systemOf(image))).toContain("Do not transcribe");
    expect(String(systemOf(text))).not.toContain("Do not transcribe");
  });

  test("an image request carries an image part", () => {
    const { messages } = buildNamePrompt({
      kind: "Image",
      imageDataUrl: "data:image/webp;base64,AAA",
    });
    const user = messages.find((message) => message.role === "user");
    expect(Array.isArray(user?.content)).toBe(true);
  });
});
