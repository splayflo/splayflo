import { getSchemaValidator } from "elysia";
import type { DispatchContract } from "@/core/llm/contracts/types";
import { DispatchContractSchema } from "./acceptedSchema";

const validator = getSchemaValidator(DispatchContractSchema, {
  additionalProperties: false,
});
export function parseDispatchContract(
  value: string | null
): DispatchContract | null | undefined {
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
