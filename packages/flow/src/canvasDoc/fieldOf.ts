import { isRecord } from "@/utils/isRecord";

/** One field of an element, whatever its declared type. */
export function fieldOf(element: object, field: string): unknown {
  return isRecord(element) ? element[field] : undefined;
}
