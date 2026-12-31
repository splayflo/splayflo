import { isRecord } from "@/types/typeguards";

export function getErrorStatusCode(error: unknown): number | undefined {
  if (!isRecord(error)) {
    return undefined;
  }

  const statusCode = error.statusCode;
  if (typeof statusCode === "number" && Number.isInteger(statusCode)) {
    return statusCode;
  }

  const status = error.status;
  if (typeof status === "number" && Number.isInteger(status)) {
    return status;
  }

  const cause = error.cause;
  if (isRecord(cause)) {
    const causeStatusCode = cause.statusCode;
    if (
      typeof causeStatusCode === "number" &&
      Number.isInteger(causeStatusCode)
    ) {
      return causeStatusCode;
    }

    const causeStatus = cause.status;
    if (typeof causeStatus === "number" && Number.isInteger(causeStatus)) {
      return causeStatus;
    }
  }

  return undefined;
}
