import { PAGE_CONVENTIONS, type PageResponse } from "@splayflo/wire";

const KEYS = ["name", "convention", "picture", "depth"];

function isConvention(value: unknown): boolean {
  return PAGE_CONVENTIONS.some((convention) => convention === value);
}

/** True for `GET /api/pages/:id`'s body: four fields, a known convention. */
export function isPageResponse(value: unknown): value is PageResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return (
    KEYS.every((key) => Reflect.has(value, key)) &&
    typeof Reflect.get(value, "name") === "string" &&
    typeof Reflect.get(value, "picture") === "string" &&
    typeof Reflect.get(value, "depth") === "string" &&
    isConvention(Reflect.get(value, "convention"))
  );
}
