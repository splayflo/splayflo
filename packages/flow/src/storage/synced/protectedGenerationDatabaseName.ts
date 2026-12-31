export const PROTECTED_GENERATION_DB_PREFIX = "splayflo-generation:";
export const PROTECTED_GENERATION_DISCOVERY_PREFIX =
  "flow:protected-generation-person:v1:";
export const PROTECTED_GENERATION_DISCOVERY_MARKER = "1";

export function protectedGenerationDatabaseName(personId: string): string {
  if (personId.length === 0) {
    throw new Error("Protected generation storage requires a person");
  }
  return `${PROTECTED_GENERATION_DB_PREFIX}${encodeURIComponent(personId)}`;
}

export function protectedGenerationDiscoveryKey(personId: string): string {
  return `${PROTECTED_GENERATION_DISCOVERY_PREFIX}${encodeURIComponent(personId)}`;
}

export function protectedGenerationPersonId(name: string): string | null {
  if (!name.startsWith(PROTECTED_GENERATION_DB_PREFIX)) {
    return null;
  }
  try {
    const personId = decodeURIComponent(
      name.slice(PROTECTED_GENERATION_DB_PREFIX.length)
    );
    return personId !== "" && protectedGenerationDatabaseName(personId) === name
      ? personId
      : null;
  } catch {
    return null;
  }
}
