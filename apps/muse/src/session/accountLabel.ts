import type { MeResponse } from "@splayflo/wire";
import type { StoredPerson } from "./types";

/** The offline identity has only the owner's normalized address. */
export function accountLabel(
  person: MeResponse | StoredPerson,
  local = import.meta.env.PUBLIC_MUSE_LOCAL_AUTH === "1"
): string {
  if (!local) {
    return person.email;
  }
  return "name" in person
    ? person.name
    : person.email.replace(/@muse\.invalid$/, "");
}
