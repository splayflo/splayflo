import {
  PROTECTED_GENERATION_DB_PREFIX,
  PROTECTED_GENERATION_DISCOVERY_MARKER,
  PROTECTED_GENERATION_DISCOVERY_PREFIX,
  protectedGenerationPersonId,
} from "./protectedGenerationDatabaseName";

/** Enumerates discovery metadata without opening a protected database. */
export async function listProtectedGenerationPeople(
  factory: IDBFactory,
  storage: Storage
): Promise<ReadonlySet<string>> {
  const people = new Set<string>();
  const add = (name: string) => {
    const personId = protectedGenerationPersonId(name);
    if (personId === null) {
      throw new Error("Unreadable protected generation database name");
    }
    people.add(personId);
  };
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(PROTECTED_GENERATION_DISCOVERY_PREFIX)) {
      if (storage.getItem(key) !== PROTECTED_GENERATION_DISCOVERY_MARKER) {
        throw new Error("Unreadable protected generation discovery marker");
      }
      add(
        `${PROTECTED_GENERATION_DB_PREFIX}${key.slice(PROTECTED_GENERATION_DISCOVERY_PREFIX.length)}`
      );
    }
  }
  if (typeof factory.databases === "function") {
    for (const { name } of await factory.databases()) {
      if (name?.startsWith(PROTECTED_GENERATION_DB_PREFIX)) {
        add(name);
      }
    }
  }
  return people;
}
