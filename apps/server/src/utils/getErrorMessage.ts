import { isRecord, isString } from "@/types/typeguards";

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (isString(error)) {
    return error;
  }
  if (isRecord(error) && isString(error.message)) {
    return error.message;
  }
  return "Request failed";
}
