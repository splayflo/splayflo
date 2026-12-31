import { CONVERSATION_SESSION_ID_PATTERN } from "./constants";
import { isWireRecord } from "./isWireRecord";
import type {
  ConversationPart,
  ConversationTurn,
  SubmissionConversation,
} from "./operationSubmission";

const SESSION_ID = new RegExp(CONVERSATION_SESSION_ID_PATTERN);

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPart(value: unknown): value is ConversationPart {
  if (isWireRecord(value, ["kind", "text"]) && value.kind === "text") {
    return isNonEmptyString(value.text);
  }
  return (
    isWireRecord(value, ["kind", "inputKey"]) &&
    value.kind === "image" &&
    isNonEmptyString(value.inputKey)
  );
}

function isTurn(value: unknown): value is ConversationTurn {
  if (isWireRecord(value, ["role", "parts"]) && value.role === "user") {
    return (
      Array.isArray(value.parts) &&
      value.parts.length > 0 &&
      value.parts.every(isPart)
    );
  }
  return (
    isWireRecord(value, ["role", "text"]) &&
    value.role === "assistant" &&
    typeof value.text === "string"
  );
}

export function isSubmissionConversation(
  value: unknown
): value is SubmissionConversation {
  return (
    isWireRecord(value, ["sessionId", "turns"]) &&
    typeof value.sessionId === "string" &&
    SESSION_ID.test(value.sessionId) &&
    Array.isArray(value.turns) &&
    value.turns.length > 0 &&
    value.turns.every(isTurn)
  );
}
