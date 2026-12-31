import { NAME_INPUT_MAX_CHARS } from "./constants";
import { SYSTEM_IMAGE, SYSTEM_TEXT } from "./nameGuidance";

type BuildNamePromptArgs = {
  kind: string;
  text?: string;
  imageDataUrl?: string;
  usedNames?: readonly string[];
};

type NameMessage = {
  role: "system" | "user";
  content: string | { type: string; text?: string; image?: string }[];
};

export function buildNamePrompt(args: BuildNamePromptArgs): {
  messages: NameMessage[];
} {
  const avoid =
    args.usedNames && args.usedNames.length > 0
      ? ` Names already used on this canvas, pick something clearly different: ${args.usedNames.join(", ")}.`
      : "";
  const instruction = `Name this ${args.kind} node.${avoid}`;

  if (args.imageDataUrl !== undefined) {
    return {
      messages: [
        { role: "system", content: SYSTEM_IMAGE },
        {
          role: "user",
          content: [
            { type: "text", text: instruction },
            { type: "image", image: args.imageDataUrl },
          ],
        },
      ],
    };
  }

  const sample = (args.text ?? "").slice(0, NAME_INPUT_MAX_CHARS);
  return {
    messages: [
      { role: "system", content: SYSTEM_TEXT },
      { role: "user", content: `${instruction}\n\nContent:\n${sample}` },
    ],
  };
}
