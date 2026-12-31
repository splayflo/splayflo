import type { OperationContract } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";

/**
 * Why this manifest's conversation cannot be admitted, or null. Images stay
 * manifest inputs, so routing still checks each one; this checks only that
 * every image belongs to exactly one turn and the turns can be sent.
 */
export function checkConversation(
  contract: OperationContract,
  manifest: SubmissionManifest
): string | null {
  const conversation = manifest.conversation;
  if (
    !conversation ||
    contract.textPolicy.kind !== "messages" ||
    contract.textPolicy.conversation === undefined
  ) {
    return "This model does not hold a conversation";
  }
  if (
    manifest.inputs.some(
      (input) =>
        input.kind === "text" &&
        (input.origin === "user" || input.origin === "input")
    )
  ) {
    return "A conversation carries its text in its turns";
  }
  const images = new Set(
    manifest.inputs.flatMap((input) =>
      input.kind === "image" && input.role === "messageImages"
        ? [input.inputKey]
        : []
    )
  );
  const named = new Set<string>();
  for (const turn of conversation.turns) {
    if (turn.role !== "user") {
      continue;
    }
    for (const part of turn.parts) {
      if (part.kind !== "image") {
        continue;
      }
      if (!images.has(part.inputKey)) {
        return "A turn names an image the submission does not carry";
      }
      if (named.has(part.inputKey)) {
        return "An image is named by two turns";
      }
      named.add(part.inputKey);
    }
  }
  if (
    manifest.inputs.some(
      (input) => input.kind === "image" && !named.has(input.inputKey)
    )
  ) {
    return "Every uploaded image must belong to a turn";
  }
  if (conversation.turns.at(-1)?.role !== "user") {
    return "A conversation must end with a user turn";
  }
  return null;
}
