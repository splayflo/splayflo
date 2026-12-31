import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import type { NewCompletion } from "./schema";

/**
 * Only an admin's completions keep their text. Anyone else's keep the model,
 * token counts, latency, status and error; the prompt, the system prompt and
 * the response are written as empty strings (`prompt` and `response` are NOT
 * NULL).
 */
export function toLoggedCompletion(
  data: NewCompletion,
  person: Person
): NewCompletion {
  if (checkAccess(person, { kind: "admin" })) {
    return data;
  }
  return { ...data, prompt: "", systemPrompt: "", response: "" };
}
