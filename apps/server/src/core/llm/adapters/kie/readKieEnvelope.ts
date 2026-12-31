import { isRecord } from "@/types/typeguards";
import { KIE_ENVELOPE_MAX_BYTES } from "./constants";
import { readKieBody } from "./readKieBody";

export async function readKieEnvelope(
  response: Response,
  signal: AbortSignal
): Promise<{
  code?: unknown;
  success?: unknown;
  data?: Record<string, unknown>;
  unrecognizedTaskData?: true;
}> {
  const bytes = await readKieBody(response, KIE_ENVELOPE_MAX_BYTES, signal);
  if (bytes === undefined) {
    throw new Error("Kie.ai response exceeded the envelope size limit");
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    // A response can be a bare HTTP refusal or an unrecognized envelope.
    return {};
  }
  if (!isRecord(body)) {
    return {};
  }
  return {
    code: body.code,
    success: body.success,
    data: isRecord(body.data) ? body.data : undefined,
    ...((body.data != null && !isRecord(body.data)) ||
    Object.hasOwn(body, "taskId")
      ? { unrecognizedTaskData: true }
      : {}),
  };
}
