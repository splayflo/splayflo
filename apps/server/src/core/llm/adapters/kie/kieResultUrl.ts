import { isRecord } from "@/types/typeguards";
import { allowedKieUrl } from "./allowedKieUrl";
import { KIE_RESULT_ORIGIN } from "./constants";

export function kieResultUrl(resultJson: unknown): URL | undefined {
  if (typeof resultJson !== "string") {
    return undefined;
  }
  try {
    const data: unknown = JSON.parse(resultJson);
    return isRecord(data) &&
      Array.isArray(data.resultUrls) &&
      data.resultUrls.length === 1
      ? allowedKieUrl(data.resultUrls[0], KIE_RESULT_ORIGIN)
      : undefined;
  } catch {
    return undefined;
  }
}
