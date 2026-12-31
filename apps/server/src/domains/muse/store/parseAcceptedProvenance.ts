import type { AcceptedProvenance } from "@splayflo/wire";
import { getSchemaValidator } from "elysia";
import { AcceptedProvenanceSchema } from "./acceptedSchema";

const validator = getSchemaValidator(AcceptedProvenanceSchema, {
  additionalProperties: false,
});
/** Null is a legacy row; undefined is corrupt stored metadata. */
export function parseAcceptedProvenance(
  value: string | null
): AcceptedProvenance | null | undefined {
  if (value === null) {
    return null;
  }
  try {
    const data: unknown = JSON.parse(value);
    if (!validator.Check(data)) {
      return undefined;
    }
    const parsed = validator.safeParse(data);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
