import { LLM_MOCK_HEADER } from "@/components/Flow/constants";

/** True when the server answered from its mock adapter. */
export function isMockResponse(response: Response): boolean {
  return response.headers.get(LLM_MOCK_HEADER) === "1";
}
