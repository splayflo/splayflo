import type { TextPolicy } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isConversationPolicy } from "./isConversationPolicy";
import { isPositiveInteger } from "./isPositiveInteger";
export function isTextPolicy(value: unknown): value is TextPolicy {
  if (isClosedRecord(value, ["kind"]) && value.kind === "none") {
    return true;
  }
  if (
    isClosedRecord(value, ["kind", "userText", "context", "conversation"]) &&
    value.kind === "messages"
  ) {
    return (
      (value.userText === "required" || value.userText === "optional") &&
      (value.context === "system-message" || value.context === "reject") &&
      (value.conversation === undefined ||
        isConversationPolicy(value.conversation))
    );
  }
  return (
    isClosedRecord(value, [
      "kind",
      "requirement",
      "context",
      "composerVersion",
      "maxLength",
      "maxUtf8Bytes",
      "blank",
    ]) &&
    value.kind === "prompt" &&
    (value.requirement === "required" || value.requirement === "optional") &&
    (value.context === "prepend" || value.context === "reject") &&
    value.composerVersion === 1 &&
    (value.maxLength === undefined || isPositiveInteger(value.maxLength)) &&
    (value.maxUtf8Bytes === undefined ||
      isPositiveInteger(value.maxUtf8Bytes)) &&
    (value.blank === "omit" || value.blank === "empty-string")
  );
}
